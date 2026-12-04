const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const csvScript = html.match(/<script id="csv-utils">([\s\S]*?)<\/script>/);
assert.ok(csvScript, 'index.html must contain the inline csv utilities');
const { VIDEO_CSV_HEADERS, csvDateParts, videoCsvRow } = vm.runInNewContext(
    `${csvScript[1]}\n({ VIDEO_CSV_HEADERS, csvDateParts, videoCsvRow });`,
);
const app = html.match(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/)[1];

const video = {
    datetime: '2024-03-05T14:07:09Z',
    type: 'Live',
    status: 'watching',
    name: 'Q&A, "part 2"',
    url: 'https://www.youtube.com/watch?v=abc123',
    note: 'line one\nline "two"',
};

test('a valid row keeps the previous column layout', () => {
    assert.equal(VIDEO_CSV_HEADERS.length, 8);
    assert.equal(
        videoCsvRow(video),
        '"2024-03-05T14:07:09.000Z","2024-03-05","14:07:09.000","Live","watching","Q&A, ""part 2""",'
            + '"https://www.youtube.com/watch?v=abc123","line one\nline ""two"""',
    );
});

test('blank and garbled dates export empty date cells instead of throwing', () => {
    for (const datetime of ['', undefined, null, 'not a date', '2024-13-45']) {
        assert.deepEqual([...csvDateParts(datetime)], ['', '', '']);
        const row = videoCsvRow({ ...video, datetime });
        assert.ok(row.startsWith('"","","","Live",'), `${datetime} -> ${row}`);
    }
});

test('type, status and url are quote-escaped like the free-text fields', () => {
    const row = videoCsvRow({
        datetime: '2024-03-05T14:07:09Z',
        type: 'Vid"eo,x',
        status: 'a"b',
        name: undefined,
        url: 'https://youtu.be/x?a="1",b',
        note: undefined,
    });
    assert.equal(
        row,
        '"2024-03-05T14:07:09.000Z","2024-03-05","14:07:09.000","Vid""eo,x","a""b","",'
            + '"https://youtu.be/x?a=""1"",b",""',
    );
    assert.equal(videoCsvRow({ ...video, status: '' }).split(',')[4], '"unwatched"');
});

test('the export button uses the shared row builder', () => {
    assert.match(app, /processedVideos\.map\(videoCsvRow\)/);
    assert.doesNotMatch(app, /toISOString\(\);\s*const dateStr/);
});

test('the export button is the tray icon, its word is the tooltip and the aria-label', () => {
    const { EXPORT_CSV_TITLE } = vm.runInNewContext(`${csvScript[1]}\n({ EXPORT_CSV_TITLE });`);
    assert.match(EXPORT_CSV_TITLE, /^Export: /);
    const button = app.match(/<button\b[^>]*onClick=\{handleExportCSV\}[^>]*>([\s\S]*?)<\/button>/);
    assert.ok(button, 'the export button must exist');
    assert.match(button[0], /title=\{EXPORT_CSV_TITLE\}/);
    assert.match(button[0], /aria-label=\{EXPORT_CSV_TITLE\}/);
    assert.equal(button[1].trim(), '<TrayIcon />', 'no text or emoji in the button, only the icon');
    assert.match(button[0], /disabled=\{!videos \|\| videos\.length === 0\}/);
});

test('the tray icon is an 18 px svg with the arrow down by default', () => {
    const icon = app.match(/const TrayIcon = [\s\S]*?<\/svg>/);
    assert.ok(icon, 'index.html must define the TrayIcon helper');
    assert.match(icon[0], /<svg[^>]*width="18"[^>]*height="18"[^>]*aria-hidden="true"/);
    assert.match(icon[0], /M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4/);
    assert.match(icon[0], /up \? [\s\S]*M17 8l-5-5-5 5[\s\S]*: [\s\S]*M7 10l5 5 5-5/);
});
