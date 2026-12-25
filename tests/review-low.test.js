const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const block = id => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`))[1];
const u = vm.runInNewContext(
    `${block('url-utils')}\n${block('refresh-utils')}\n${block('csv-utils')}\n({ changedFields, dropDeletedRows, mergeLocalEdits, sameSheetRows, videoType, channelHandle, csvField });`,
    { URL },
);
const plain = v => JSON.parse(JSON.stringify(v));
const row = (id, extra = {}) => ({ url: `https://www.youtube.com/watch?v=${id}`, created: '2024-01-01T00:00:00.000Z', updated: '2024-01-02T00:00:00.000Z', ...extra });
const urls = rows => plain(rows).map(v => v.url.split('v=')[1]);

test('a tab writes only the fields it changed, so a key typed in another tab stays', () => {
    const atStart = { apiKey: '', themeMode: 'light' };
    const stored = { apiKey: 'typed elsewhere', themeMode: 'light' };
    assert.deepEqual(plain(u.changedFields(stored, atStart, { apiKey: '', themeMode: 'dark' })), { apiKey: 'typed elsewhere', themeMode: 'dark' });
    assert.deepEqual(plain(u.changedFields({}, null, atStart)), atStart);
});

test('a row deleted in the sheet stays deleted, a row never on it is kept', () => {
    const local = [row('gone', { onSheet: 'sid' }), row('new'), row('kept', { onSheet: 'sid' })];
    const sheet = [row('kept')];
    assert.deepEqual(urls(u.mergeLocalEdits(local, sheet, 'now', 'sid').rows), ['kept', 'new']);
    assert.deepEqual(urls(u.dropDeletedRows(local, [], 'sid')), ['gone', 'new', 'kept']);
    assert.deepEqual(urls(u.dropDeletedRows(local, sheet, 'other spreadsheet')), ['gone', 'new', 'kept']);
    assert.equal(u.mergeLocalEdits([], sheet, 'now', 'sid').rows[0].onSheet, 'sid');
});

test('an unchanged list is the same sheet rows, a new one is not', () => {
    const rows = [row('a', { status: 'watched' })];
    assert.ok(u.sameSheetRows([{ ...rows[0], onSheet: 'sid', type: 'Video', note: '' }], rows));
    assert.ok(!u.sameSheetRows([...rows, row('b')], rows));
    assert.ok(!u.sameSheetRows([{ ...rows[0], note: 'x' }], rows));
});

test('live and shorts are whole words', () => {
    assert.deepEqual(['Delivery of price', 'Olive oil', 'Upstream', 'LIVE session', 'Stream #3', 'tip #shorts'].map(u.videoType),
        ['Video', 'Video', 'Video', 'Live', 'Live', 'Shorts']);
});

test('text that starts like a formula is quoted in the CSV', () => {
    assert.deepEqual(['=1+1', '+a', '-b', '@c', 'd=e', ''].map(u.csvField), ['"\'=1+1"', '"\'+a"', '"\'-b"', '"\'@c"', '"d=e"', '""']);
});

test('a handle in any alphabet is read and gets its own tab', () => {
    assert.equal(u.channelHandle('https://www.youtube.com/@Канал/videos'), 'Канал');
    assert.equal(u.channelHandle('https://www.youtube.com/@%D0%9A%D0%B0%D0%BD%D0%B0%D0%BB?x=1'), 'Канал');
    assert.equal(u.channelHandle('some name'), '');
    const getChannelTab = new Function(`const DEFAULT_SHEET_PREFIX = 'YT-';\n${html.match(/const getChannelTab = [\s\S]*?\n    \};/)[0]}\nreturn getChannelTab;`)();
    assert.equal(getChannelTab('Канал.tv'), 'YT-Канал_tv');
});

test('Tailwind is the repository copy with a matching checksum', () => {
    const [, file, sum] = html.match(/<script src="\.\/(lib\/[^"]+)" integrity="sha384-([^"]+)"/);
    assert.equal(createHash('sha384').update(readFileSync(path.join(root, file))).digest('base64'), sum);
});
