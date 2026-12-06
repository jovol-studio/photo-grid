const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/i18n.js'), 'utf8');
function context(storage) {
  const sandbox = { localStorage: storage };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return { sandbox, run: (code) => vm.runInContext(code, sandbox) };
}

test('all static UI text and accessible labels have Traditional Chinese translations', () => {
  const { run } = context();
  const catalog = run('chineseTranslations');
  const html = fs.readFileSync(require.resolve('../index.html'), 'utf8').split('<body>')[1].split('<script')[0];
  const strings = [...html.matchAll(/>([^<>]+)</g)].map((m) => m[1].trim());
  strings.push(...[...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map((m) => m[1]));
  const exempt = new Set(['PhotoGrid', '中', 'ENG', 'Switch to Traditional Chinese']);
  for (const text of strings) {
    if (!/[A-Za-z]/.test(text) || /^\d+ px$/.test(text) || exempt.has(text)) continue;
    assert.ok(Object.hasOwn(catalog, text), `Missing translation: ${text}`);
  }
});

test('saved language restores, interpolation works, English round trip and unavailable storage are safe', () => {
  const { run } = context({ getItem: () => 'zh-Hant' });
  assert.equal(run('currentLanguage'), 'zh-Hant');
  assert.equal(run("t('Photo {n}', {n: 3})"), '相片 3');
  assert.equal(run("t('Choose a {n} × {n} pattern', {n: 4})"), '選擇 4 × 4 版型');
  run("currentLanguage = 'en'");
  assert.equal(run("t('Photo {n}', {n: 3})"), 'Photo 3');
  assert.equal(context({ getItem() { throw Error('Blocked'); } }).run('currentLanguage'), 'en');
  assert.equal(context({ getItem: () => 'invalid' }).run('currentLanguage'), 'en');
});

test('static translation preserves nested controls and restores original English whitespace', () => {
  const { sandbox, run } = context();
  const label = { nodeValue: 'Border size ' };
  const output = { nodeValue: '12 px' };
  const link = { nodeValue: 'full license' };
  const nodes = [label, output, link];
  const button = { setAttribute() {}, querySelector: () => ({ classList: { toggle() {} } }) };
  sandbox.NodeFilter = { SHOW_TEXT: 4 };
  sandbox.document = {
    body: {}, documentElement: {},
    createTreeWalker() { let index = -1; return { nextNode() { return ++index < nodes.length; }, get currentNode() { return nodes[index]; } }; },
    querySelectorAll: () => [], querySelector: () => button,
  };
  run("initializeLanguage(); currentLanguage = 'zh-Hant'; applyLanguage();");
  assert.equal(label.nodeValue, '邊框粗幼 ');
  assert.equal(output.nodeValue, '12 px');
  assert.equal(link.nodeValue, '完整授權條款');
  assert.equal(sandbox.document.documentElement.lang, 'zh-Hant');
  run("currentLanguage = 'en'; applyLanguage();");
  assert.equal(label.nodeValue, 'Border size ');
  assert.equal(link.nodeValue, 'full license');
});
