const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const themeScript = html.match(/<script id="theme-utils">([\s\S]*?)<\/script>/);
assert.ok(themeScript, 'index.html must contain the inline theme utilities');
const bootScript = html.match(/<script id="theme-boot">([\s\S]*?)<\/script>/);
assert.ok(bootScript, 'index.html must contain the pre-paint theme script');
const { isThemeMode, nextThemeMode, isDarkTheme, themeIcon, themeTitle, themeFromPrefs, themeFromStored, DEFAULT_THEME_MODE } = vm.runInNewContext(
    `${themeScript[1]}\n({ isThemeMode, nextThemeMode, isDarkTheme, themeIcon, themeTitle, themeFromPrefs, themeFromStored, DEFAULT_THEME_MODE });`,
);

test('a click cycles light, dark, system; stored values are validated', () => {
    assert.deepEqual(['light', 'dark', 'system'].map(nextThemeMode), ['dark', 'system', 'light']);
    assert.equal(isThemeMode('system'), true);
    assert.equal(isThemeMode('auto'), false);
    assert.equal(isThemeMode('blue'), false);
    assert.equal(isThemeMode(undefined), false);
    assert.equal(DEFAULT_THEME_MODE, 'system');
});

test('dark only for dark, or system when the OS is dark', () => {
    assert.deepEqual([isDarkTheme('light', true), isDarkTheme('dark', false), isDarkTheme('system', true), isDarkTheme('system', false)], [false, true, true, false]);
});

test('icon is the theme in use, system shows the current one with an A', () => {
    assert.deepEqual({ ...themeIcon('light', true) }, { icon: '☀', auto: false });
    assert.deepEqual({ ...themeIcon('dark', false) }, { icon: '🌙', auto: false });
    assert.deepEqual({ ...themeIcon('system', true) }, { icon: '🌙', auto: true });
    assert.deepEqual({ ...themeIcon('system', false) }, { icon: '☀', auto: true });
});

test('title names the mode in use and what a click does', () => {
    assert.equal(themeTitle('light', false), 'Light theme. Click: dark theme');
    assert.equal(themeTitle('dark', false), 'Dark theme. Click: system theme');
    assert.equal(themeTitle('system', true), 'System theme, now dark. Click: light theme');
    assert.equal(themeTitle('system', false), 'System theme, now light. Click: light theme');
});

test('prefs record: the old clock auto and junk read as system, the older boolean dark is kept, nothing is system', () => {
    assert.equal(themeFromPrefs({ themeMode: 'auto' }), 'system');
    assert.equal(themeFromPrefs({ themeMode: 'auto', dark: true }), 'system');
    assert.equal(themeFromPrefs({ themeMode: 'junk' }), 'system');
    assert.equal(themeFromPrefs({ themeMode: 'light', dark: true }), 'light');
    assert.equal(themeFromPrefs({ themeMode: 'dark' }), 'dark');
    assert.equal(themeFromPrefs({ dark: true }), 'dark');
    assert.equal(themeFromPrefs({ dark: false }), 'light');
    assert.equal(themeFromPrefs({}), 'system');
    assert.equal(themeFromPrefs(null), 'system');
});

test('storage event of another tab: its mode, system for a removed or broken record', () => {
    assert.equal(themeFromStored(JSON.stringify({ apiKey: 'x', themeMode: 'dark' })), 'dark');
    assert.equal(themeFromStored(JSON.stringify({ themeMode: 'auto' })), 'system');
    assert.equal(themeFromStored(null), 'system');
    assert.equal(themeFromStored('not json'), 'system');
});

test('the pre-paint script agrees with the page rules for every stored record and OS setting', () => {
    const records = [null, '{}', 'not json', '{"themeMode":"light"}', '{"themeMode":"dark"}', '{"themeMode":"system"}', '{"themeMode":"auto"}', '{"themeMode":"junk"}', '{"dark":true}', '{"dark":false}', '{"themeMode":"light","dark":true}'];
    let n = 0;
    for (const stored of records) {
        for (const sys of [false, true]) {
            const classes = new Set();
            const dataset = {};
            const style = {};
            const localStorage = { getItem: k => (k === 'yt-dashboard-prefs' ? stored : null) };
            const document = { documentElement: { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, style, dataset } };
            vm.runInNewContext(bootScript[1], { localStorage, window: { matchMedia: () => ({ matches: sys }) }, document });
            let parsed = null;
            try { parsed = JSON.parse(stored); } catch { parsed = null; }
            const mode = themeFromPrefs(parsed);
            const dark = isDarkTheme(mode, sys);
            assert.equal(classes.has('dark'), dark, `${stored} ${sys}`);
            assert.equal(dataset.themeMode, mode);
            assert.equal(style.backgroundColor, dark ? '#020617' : '#f8fafc');
            assert.equal(style.colorScheme, dark ? 'dark' : 'light');
            n++;
        }
    }
    assert.equal(n, 22);
});

test('a blocked storage or matchMedia leaves system and does not throw', () => {
    const dataset = {};
    const document = { documentElement: { classList: { toggle() {} }, style: {}, dataset } };
    vm.runInNewContext(bootScript[1], { localStorage: { getItem() { throw new Error('blocked'); } }, window: { matchMedia() { throw new Error('none'); } }, document });
    assert.equal(dataset.themeMode, 'system');
});

test('the prefs key of the boot script is the one the page stores', () => {
    assert.match(html, /const LS_P = 'yt-dashboard-prefs';/);
    assert.ok(bootScript[1].includes("'yt-dashboard-prefs'"));
});
