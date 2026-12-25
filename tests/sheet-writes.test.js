const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const app = html.match(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/)[1];

// Top-level helpers: one-liners end on their own line, blocks end with "    };", "    });" or "    ]);".
const pick = (name) => {
    const m = app.match(new RegExp(`\\n    const ${name} = (?:[^\\n]*;(?=\\n)|[^\\n]*[{[]\\n[\\s\\S]*?\\n    (?:\\}\\)?|\\]\\));)`));
    assert.ok(m, `${name} must exist`);
    return m[0];
};

// Real nid/qt/sr/videoSheetRow and both writers, with a recorded fake Sheets client.
const load = (respond = () => ({}), { tab = 'YT_chan', grid = 1000 } = {}) => {
    const calls = [];
    const sa = async (p, tok, init = {}) => {
        const call = { method: init.method || 'GET', path: decodeURIComponent(p), body: init.body ? JSON.parse(init.body) : null };
        // The grid size read of a full write is answered here and not recorded.
        if (call.path.includes('?fields=')) return { sheets: [{ properties: { title: tab, gridProperties: { rowCount: grid } } }] };
        calls.push(call);
        return respond(call);
    };
    const src = ['nid', 'qt', 'sr', 'videoSheetRow', 'readVideosFromSheet', 'writeVideosToSheet', 'EDIT_COLUMNS', 'writeVideoRowToSheet',
        'sheetQueue', 'queueSheetWrite', 'unsentEdits', 'editKey', 'holdEdit', 'sendEdit'].map(pick).join('\n');
    const api = new Function('sa', 'dbg', `${src}\nreturn { readVideosFromSheet, writeVideosToSheet, writeVideoRowToSheet, holdEdit, sendEdit };`)(sa, () => {});
    return { ...api, calls };
};

// The batch write of single cells as "range=value" strings.
const cells = call => call.body.data.map(d => `${d.range}=${d.values[0][0]}`);

const video = (id, extra = {}) => ({
    datetime: '2024-01-01T00:00:00Z', type: 'Video', name: `n${id}`,
    url: `https://www.youtube.com/watch?v=${id}`, status: 'unwatched', note: '',
    created: '2024-01-02T00:00:00Z', updated: '2024-01-02T00:00:00Z', ...extra,
});

test('full write overwrites rows in place first, then clears only the tail', async () => {
    const { writeVideosToSheet, calls } = load();
    await writeVideosToSheet('tok', 'sid', 'YT_chan', [video('a'), video('b')]);
    assert.deepEqual(calls.map(c => `${c.method} ${c.path}`), [
        'PUT /spreadsheets/sid/values/YT_chan!A2:H3?valueInputOption=RAW',
        'POST /spreadsheets/sid/values/YT_chan!A4:H:clear',
    ]);
    assert.equal(calls[0].body.values.length, 2);
    assert.equal(calls[0].body.values[1][3], 'https://www.youtube.com/watch?v=b');
});

test('a failed full write never clears the sheet', async () => {
    const { writeVideosToSheet, calls } = load(c => {
        if (c.method === 'PUT') throw Object.assign(new Error('Google API 500'), { status: 500 });
        return {};
    });
    await assert.rejects(writeVideosToSheet('tok', 'sid', 'YT_chan', [video('a')]), /500/);
    assert.equal(calls.length, 1);
    assert.ok(!calls.some(c => c.path.endsWith(':clear')));
});

test('an empty list clears the data rows and keeps the header', async () => {
    const { writeVideosToSheet, calls } = load(undefined, { tab: "YT-my chan's" });
    await writeVideosToSheet('tok', 'sid', "YT-my chan's", []);
    assert.deepEqual(calls.map(c => `${c.method} ${c.path}`), [
        "POST /spreadsheets/sid/values/'YT-my chan''s'!A2:H:clear",
    ]);
});

test('the tail is cleared only while the grid has rows below the list', async () => {
    for (const [count, grid, cleared] of [[900, 1000, true], [998, 1000, true], [999, 1000, false], [1200, 1000, false]]) {
        const { writeVideosToSheet, calls } = load(undefined, { grid });
        await writeVideosToSheet('tok', 'sid', 'YT_chan', Array.from({ length: count }, (_, i) => video(`v${i}`)));
        assert.equal(calls.some(c => c.path.endsWith(':clear')), cleared, `${count} videos`);
    }
});

test('a status change writes only the status and updated cells of that url', async () => {
    const changed = video('c', { status: 'watched', note: 'done' });
    const { writeVideoRowToSheet, calls } = load(c => (c.method === 'GET'
        ? { values: [[video('a').url], [], [changed.url], [video('d').url]] }
        : {}));
    await writeVideoRowToSheet('tok', 'sid', 'YT_chan', changed, ['status']);
    assert.deepEqual(calls.map(c => `${c.method} ${c.path}`), [
        'GET /spreadsheets/sid/values/YT_chan!D2:D',
        'POST /spreadsheets/sid/values:batchUpdate',
    ]);
    assert.equal(calls[1].body.valueInputOption, 'RAW');
    assert.deepEqual(cells(calls[1]), ['YT_chan!E4=watched', `YT_chan!H4=${changed.updated}`]);
});

test('a note change never writes the status; the first row maps to sheet row 2', async () => {
    const changed = video('a', { note: 'mine' });
    const { writeVideoRowToSheet, calls } = load(c => (c.method === 'GET' ? { values: [[changed.url]] } : {}));
    await writeVideoRowToSheet('tok', 'sid', 'YT_chan', changed, ['note']);
    assert.deepEqual(cells(calls[1]), ['YT_chan!F2=mine', `YT_chan!H2=${changed.updated}`]);
});

test('edits are written one at a time, in the order they were made', async () => {
    const { sendEdit } = load();
    const seen = [];
    let release;
    const slow = sendEdit('k', 'status', async () => {
        await new Promise(ok => { release = ok; });
        seen.push('first');
    });
    const fast = sendEdit('k', 'status', async () => { seen.push('second'); });
    await new Promise(setImmediate);
    assert.deepEqual(seen, []);
    release();
    await Promise.all([slow, fast]);
    assert.deepEqual(seen, ['first', 'second']);
});

test('a field that did not reach the sheet goes with the next write of that row', async () => {
    const { sendEdit, holdEdit } = load();
    const sent = [];
    const ok = async fields => { sent.push(fields.sort()); };
    await assert.rejects(sendEdit('a', 'note', async () => { throw new Error('offline'); }), /offline/);
    await sendEdit('b', 'status', ok);
    await sendEdit('a', 'status', ok);
    await sendEdit('a', 'status', ok);
    holdEdit('c', 'note');
    await sendEdit('c', 'status', ok);
    assert.deepEqual(sent, [['status'], ['note', 'status'], ['status'], ['note', 'status']]);
});

test('a url missing from the sheet is appended, nothing is cleared', async () => {
    const changed = video('z');
    const { writeVideoRowToSheet, calls } = load(() => ({}));
    await writeVideoRowToSheet('tok', 'sid', 'YT_chan', changed, ['status']);
    assert.deepEqual(calls.map(c => `${c.method} ${c.path}`), [
        'GET /spreadsheets/sid/values/YT_chan!D2:D',
        'POST /spreadsheets/sid/values/YT_chan!A1:H1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
    ]);
    assert.equal(calls[1].body.values[0][3], changed.url);
});

test('status and note edits sync one row, list syncs keep the full write', () => {
    assert.match(app, /syncToGoogle\(next, currentHandle, next\.find\(v => v\.url === url\), field\)/);
    assert.match(app, /keepEdit\(next, url, 'note'\);/);
    assert.match(app, /keepEdit\(nextVideos, url, 'status'\);/);
    assert.match(app, /if \(changedVideo\) await writeVideoRowToSheet\(token, sid, tab, changedVideo, fields\);\s*else await writeVideosToSheet\(token, sid, tab, videosToSave\);/);
    assert.doesNotMatch(app, /A2:H'\)\)\}:clear`[\s\S]*?A2:H'\);/);
});

// Sheet rows as the Sheets API returns them: A..H = datetime, type, name, url, status, note, created, updated.
const sheetRow = (url, name) => ['2024-01-01T00:00:00Z', 'Video', name, url, 'watched', `note ${name}`, '2024-01-02T00:00:00Z', '2024-01-03T00:00:00Z'];
const unlinkedRows = [
    sheetRow('http://www.youtube.com/watch?v=hand', 'http'),
    sheetRow('https://vimeo.com/123', 'other host'),
    sheetRow('javascript:alert(1)', 'script'),
];

test('rows with http, other host or script urls are kept on read, only blank urls are dropped', async () => {
    const { readVideosFromSheet } = load(() => ({
        values: [sheetRow('https://www.youtube.com/watch?v=a', 'yt'), ...unlinkedRows, sheetRow('', 'blank')],
    }));
    const videos = await readVideosFromSheet('tok', 'sid', 'YT_chan');
    assert.deepEqual(videos.map(v => v.url), [
        'https://www.youtube.com/watch?v=a',
        'http://www.youtube.com/watch?v=hand',
        'https://vimeo.com/123',
        'javascript:alert(1)',
    ]);
});

test('a full sync writes unlinked rows back unchanged', async () => {
    const rows = [sheetRow('https://www.youtube.com/watch?v=a', 'yt'), ...unlinkedRows];
    const { readVideosFromSheet, writeVideosToSheet, calls } = load(c => (c.method === 'GET' ? { values: rows } : {}));
    const videos = await readVideosFromSheet('tok', 'sid', 'YT_chan');
    await writeVideosToSheet('tok', 'sid', 'YT_chan', videos);
    const put = calls.find(c => c.method === 'PUT');
    assert.equal(put.path, '/spreadsheets/sid/values/YT_chan!A2:H5?valueInputOption=RAW');
    assert.deepEqual(put.body.values, rows);
    assert.equal(calls.at(-1).path, '/spreadsheets/sid/values/YT_chan!A6:H:clear');
});

test('a status edit on an unlinked row rewrites that row by its url', async () => {
    const http = 'http://www.youtube.com/watch?v=hand';
    const { writeVideoRowToSheet, calls } = load(c => (c.method === 'GET' ? { values: [[video('a').url], [http]] } : {}));
    await writeVideoRowToSheet('tok', 'sid', 'YT_chan', video('x', { url: http, status: 'watched' }), ['status']);
    assert.equal(cells(calls[1])[0], 'YT_chan!E3=watched');
});
