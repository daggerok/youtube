const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

// Runs the page's own load and edit code with a fake React state, browser storage, YouTube and sheet.
const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const block = id => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`))[1];
const app = html.match(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/)[1];
const between = (from, to) => {
    const start = app.indexOf(from);
    const end = app.indexOf(to, start);
    assert.ok(start >= 0 && end > start, `index.html must contain "${from}" before "${to}"`);
    return app.slice(start, end);
};
const source = [
    block('url-utils'),
    block('refresh-utils'),
    between('const unsavedCache = {}', 'const sliderToScale'),
    between('const sheetQueue', 'const createNewSpreadsheet'),
    between('const extractUsername', '// --- Google Auth helpers'),
    between('const showHandle', '// --- Zero-click startup sync'),
    between('const keepEdit', '// --- Save Note'),
    between('const toggleStatus', '// --- CSV Export'),
    between('const handleGsAttach', 'const handleCreateGsSpreadsheet'),
].join('\n');

const row = (id, extra = {}) => ({
    datetime: '2024-01-01T00:00:00Z', type: 'Video', name: `n${id}`, url: `https://www.youtube.com/watch?v=${id}`,
    status: 'unwatched', note: '', created: '2024-01-02T00:00:00.000Z', updated: '2024-01-02T00:00:00.000Z', ...extra,
});
const ids = list => (list || []).map(v => v.url.split('v=')[1]);
const clone = v => JSON.parse(JSON.stringify(v));
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

const page = ({ known = ['demo', 'other'], apiKey = 'key', google = true, handle = 'demo' } = {}) => {
    const store = { 'yt-meta-map': JSON.stringify(Object.fromEntries(known.map(h => [h, { channelId: `id-${h}`, uploadsPlaylistId: `up-${h}` }]))) };
    const localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
    const tabs = {};
    const state = {
        apiKey, channelUrl: `https://www.youtube.com/@${handle}`, videos: null, currentChannelId: null, currentHandle: handle,
        loading: false, error: null, isGoogleReady: google, gsConfig: { spreadsheetId: 'sheet' },
    };
    const env = {
        LS_META: 'yt-meta-map', localStorage, URL,
        shownHandleRef: { current: handle }, loadSeqRef: { current: 0 },
        fetch: async () => { throw new Error('no YouTube in this test'); },
        loadFromGoogle: async h => (google ? clone(tabs[h] || []) : null),
        syncToGoogle: async (list, h, changed) => {
            if (!google) return false;
            const old = tabs[h] || [];
            if (!changed) tabs[h] = clone(list);
            else tabs[h] = [...old.filter(v => v.url !== changed.url), clone(changed)];
            return true;
        },
        reportSaved: () => {}, log: () => {}, setLogs: () => {}, setShowSettings: () => {}, setGsSyncing: () => {}, setSheetOkTab: () => {},
        updateGsConfig: () => {}, formatDate: String, em: e => e.message, nid: v => v, surl: v => v,
        getChannelTab: h => h, ensureVideoTab: async () => {},
        readVideosFromSheet: async (_, __, tab) => clone(tabs[tab] || []),
        writeVideosToSheet: async (_, __, tab, list) => { tabs[tab] = clone(list); },
        runWithGoogleAuthFromClick: operation => operation('token'),
    };
    for (const key of Object.keys(state)) {
        env[`set${key[0].toUpperCase()}${key.slice(1)}`] = v => { state[key] = typeof v === 'function' ? v(state[key]) : v; };
    }
    const make = new Function(...Object.keys(env), ...Object.keys(state), `${source}\nreturn { handleFetch, toggleStatus, handleGsAttach };`);
    return {
        state, env, tabs,
        // One render: the handlers see the state of this moment.
        ui: () => make(...Object.values(env), ...Object.values(state)),
        type(h) { state.channelUrl = `https://www.youtube.com/@${h}`; },
        cache: (h, list) => {
            if (list) store[`yt-data-id-${h}`] = JSON.stringify(list);
            return JSON.parse(store[`yt-data-id-${h}`] || 'null');
        },
    };
};
const shown = p => [p.state.currentHandle, p.state.currentChannelId, ids(p.state.videos)];
const answer = body => ({ ok: true, status: 200, json: async () => body });
const video = id => ({ snippet: { title: `n${id}`, publishedAt: '2024-02-01T00:00:00Z', resourceId: { videoId: id } } });

test('YouTube refuses the second channel: a click stays in the channel on screen', async () => {
    const p = page({ google: false });
    p.cache('demo', [row('d1')]);
    p.cache('other', [row('o1', { note: 'keep me' })]);
    await p.ui().handleFetch('load');
    p.type('other');
    p.env.fetch = async () => ({ ok: false, status: 403 });
    await p.ui().handleFetch('update');
    assert.match(p.state.error, /403/);
    assert.equal(p.state.loading, false);
    assert.deepEqual(shown(p), ['demo', 'id-demo', ['d1']]);
    p.ui().toggleStatus(row('d1').url);
    await settle();
    assert.equal(p.cache('demo')[0].status, 'watching');
    assert.deepEqual(p.cache('other').map(v => [v.url, v.note]), [[row('o1').url, 'keep me']]);
});

test('a typo in the handle: a click makes no new tab', async () => {
    const p = page();
    p.tabs.demo = [row('d1')];
    await p.ui().handleFetch('load');
    p.type('dmeo');
    p.env.fetch = async () => answer({ items: [] });
    await p.ui().handleFetch('load');
    assert.match(p.state.error, /not found/);
    assert.deepEqual(shown(p), ['demo', 'id-demo', ['d1']]);
    p.ui().toggleStatus(row('d1').url);
    await settle();
    assert.deepEqual(Object.keys(p.tabs), ['demo']);
    assert.equal(p.tabs.demo[0].status, 'watching');
});

for (const order of [['demo', 'other'], ['other', 'demo']]) {
    test(`two loads at once, ${order[0]} answers first: only the last one is shown`, async () => {
        const p = page();
        p.tabs.demo = [row('d1')];
        p.tabs.other = [row('o1')];
        const gates = {};
        const read = p.env.loadFromGoogle;
        p.env.loadFromGoogle = async h => { await new Promise(open => { gates[h] = open; }); return read(h); };
        const first = p.ui().handleFetch('load');
        p.type('other');
        const second = p.ui().handleFetch('load');
        await settle();
        gates[order[0]]();
        await settle();
        assert.equal(p.state.loading, order[0] === 'demo');
        gates[order[1]]();
        await Promise.all([first, second]);
        assert.equal(p.state.loading, false);
        assert.deepEqual(shown(p), ['other', 'id-other', ['o1']]);
        p.ui().toggleStatus(row('o1').url);
        await settle();
        assert.deepEqual([ids(p.tabs.demo), ids(p.tabs.other)], [['d1'], ['o1']]);
        assert.deepEqual(ids(p.cache('other')), ['o1']);
    });
}

test('an overtaken load that fails later shows no error', async () => {
    const p = page();
    p.tabs.other = [row('o1')];
    let refuse;
    p.env.fetch = () => new Promise((_, reject) => { refuse = reject; });
    const first = p.ui().handleFetch('update');
    await settle();
    p.type('other');
    await p.ui().handleFetch('load');
    refuse(new Error('late'));
    await first;
    assert.equal(p.state.error, null);
    assert.deepEqual(shown(p), ['other', 'id-other', ['o1']]);
});

test('a channel loaded from YouTube is shown with its own handle and id', async () => {
    const p = page();
    p.tabs.demo = [row('d1')];
    await p.ui().handleFetch('load');
    p.type('other');
    p.env.fetch = async () => answer({ items: [video('o1')] });
    await p.ui().handleFetch('update');
    assert.deepEqual(shown(p), ['other', 'id-other', ['o1']]);
    assert.deepEqual([ids(p.tabs.demo), ids(p.tabs.other)], [['d1'], ['o1']]);
});

test('an unknown channel without a YouTube key says so and keeps the list', async () => {
    const p = page({ known: ['demo'], apiKey: '' });
    p.tabs.demo = [row('d1')];
    await p.ui().handleFetch('load');
    p.type('other');
    await p.ui().handleFetch('load');
    assert.match(p.state.error, /@other is not opened/);
    assert.deepEqual(shown(p), ['demo', 'id-demo', ['d1']]);
});

test('Update reads the page to its end: a known video does not hide the unknown ones below it', async () => {
    const p = page();
    p.tabs.demo = [row('known', { datetime: '2024-03-01T00:00:00Z' })];
    p.env.fetch = async () => answer({ items: [video('known'), video('below')] });
    await p.ui().handleFetch('update');
    assert.deepEqual(ids(p.state.videos).sort(), ['below', 'known']);
});

test('an Update with nothing new does not rewrite the tab, and a row deleted there stays deleted', async () => {
    const p = page();
    p.tabs.demo = [row('a'), row('hand')];
    await p.ui().handleFetch('load');
    let writes = 0;
    const sync = p.env.syncToGoogle;
    p.env.syncToGoogle = async (...args) => { writes += 1; return sync(...args); };
    p.env.fetch = async () => answer({ items: [video('a')] });
    await p.ui().handleFetch('update');
    assert.equal(writes, 0);
    p.tabs.demo = p.tabs.demo.filter(v => !v.url.endsWith('hand'));
    await p.ui().handleFetch('update');
    assert.deepEqual([ids(p.state.videos), ids(p.tabs.demo), writes], [['a'], ['a'], 0]);
});

test('with nothing on screen the typed channel is the one the sheet is attached for', async () => {
    const p = page({ known: [], apiKey: '' });
    p.tabs.other = [row('o1')];
    p.type('other');
    await p.ui().handleFetch('load');
    await p.ui().handleGsAttach();
    assert.deepEqual([p.state.currentHandle, ids(p.state.videos)], ['other', ['o1']]);
});

test('a sheet attached for the first channel does not replace the second one', async () => {
    const p = page();
    p.tabs.demo = [row('d1')];
    p.tabs.other = [row('o1')];
    await p.ui().handleFetch('load');
    let open;
    p.env.ensureVideoTab = () => new Promise(resolve => { open = resolve; });
    const attach = p.ui().handleGsAttach();
    await settle();
    p.type('other');
    await p.ui().handleFetch('load');
    open();
    await attach;
    assert.deepEqual(shown(p), ['other', 'id-other', ['o1']]);
    assert.deepEqual(ids(p.cache('demo')), ['d1']);
});
