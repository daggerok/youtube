const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const block = id => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`))[1];
const mergeInVm = vm.runInNewContext(`${block('url-utils')}\n${block('refresh-utils')}\nmergeLocalEdits;`, { URL });
const NOW = '2024-06-01T00:00:00.000Z';
// The vm realm has its own Object prototype; compare plain copies.
const merge = (local, sheet) => JSON.parse(JSON.stringify(mergeInVm(local, sheet, NOW)));
const app = html.match(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/)[1];

const row = (id, extra = {}) => ({
    datetime: '2024-01-01T00:00:00Z', type: 'Video', name: `n${id}`, url: `https://www.youtube.com/watch?v=${id}`,
    status: 'unwatched', note: '', created: '2024-01-02T00:00:00.000Z', updated: '2024-01-02T00:00:00.000Z', ...extra,
});
const day = n => `2024-03-0${n}T00:00:00.000Z`;

test('a note and a status saved only here beat the older sheet rows and are written back', () => {
    const sheet = [row('a', { note: 'old', updated: day(1) }), row('b'), row('c')];
    const local = [row('a', { note: 'new', updated: day(2) }), row('b', { status: 'watched', updated: day(2) }), row('c')];
    const { rows, changed } = merge(local, sheet);
    assert.equal(changed, true);
    assert.deepEqual(rows.map(v => [v.note, v.status]), [['new', 'unwatched'], ['', 'watched'], ['', 'unwatched']]);
    assert.equal(rows[0].updated, day(2));
});

test('a newer edit from another device wins and nothing is written', () => {
    const sheet = [row('a', { note: 'other device', updated: day(3) })];
    const { rows, changed } = merge([row('a', { note: 'mine', updated: day(2) })], sheet);
    assert.deepEqual(rows, sheet);
    assert.equal(changed, false);
});

test('a cell changed by hand in the sheet (same updated) wins', () => {
    const { rows, changed } = merge([row('a', { note: 'synced', updated: day(2) })], [row('a', { note: 'by hand', updated: day(2) })]);
    assert.equal(rows[0].note, 'by hand');
    assert.equal(changed, false);
});

test('a video only found on YouTube here later is not an edit', () => {
    const sheet = [row('a', { status: 'watched', note: 'keep', updated: day(1) })];
    const { rows, changed } = merge([row('a', { created: day(4), updated: day(4) })], sheet);
    assert.deepEqual(rows, sheet);
    assert.equal(changed, false);
});

test('a sheet row without dates loses to a local edit, and only to an edit', () => {
    const sheet = [row('a', { note: 'hand', created: '', updated: '' }), row('b', { note: 'hand', created: '', updated: '' })];
    const { rows } = merge([row('a', { note: 'mine', updated: day(2) }), row('b')], sheet);
    assert.deepEqual(rows.map(v => v.note), ['mine', 'hand']);
    assert.deepEqual([rows[1].created, rows[1].updated], [NOW, NOW]);
});

test('an edited row the sheet does not have is added, an untouched one is not', () => {
    const { rows, changed } = merge([row('b', { note: 'mine', updated: day(2) }), row('c')], [row('a')]);
    assert.deepEqual(rows.map(v => v.name), ['na', 'nb']);
    assert.equal(changed, true);
});

test('the title and duplicate rows of the sheet stay', () => {
    const sheet = [row('a', { name: 'fixed title' }), row('b'), row('a', { name: 'second' })];
    const { rows } = merge([row('a', { note: 'mine', updated: day(2) })], sheet);
    assert.deepEqual(rows.map(v => [v.name, v.note]), [['fixed title', 'mine'], ['nb', ''], ['second', 'mine']]);
});

// Real getCache and setCache with a fake localStorage.
const loadCache = (localStorage) => {
    const src = app.match(/\n    const unsavedCache = \{\};[\s\S]*?\n    const setCache = [\s\S]*?\n    \};/)[0];
    return new Function('localStorage', `${src}\nreturn { getCache, setCache };`)(localStorage);
};

test('setCache says when the browser refused the list, and keeps it for this page', () => {
    const store = { 'yt-data-ch': JSON.stringify([row('a', { note: 'old' })]) };
    let full = true;
    const { getCache, setCache } = loadCache({
        getItem: k => store[k] ?? null,
        setItem: (k, v) => { if (full) throw new Error('QuotaExceededError'); store[k] = v; },
    });
    assert.equal(setCache('ch', [row('a', { note: 'new' })]), false);
    assert.equal(getCache('ch')[0].note, 'new');
    assert.equal(JSON.parse(store['yt-data-ch'])[0].note, 'old');
    full = false;
    assert.equal(setCache('ch', [row('a', { note: 'newer' })]), true);
    assert.equal(getCache('ch')[0].note, 'newer');
    assert.equal(JSON.parse(store['yt-data-ch'])[0].note, 'newer');
});
