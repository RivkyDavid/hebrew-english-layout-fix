const assert = require('assert');
const c = require('../lib/core');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('✓', name); };
t('const <-> בםמדא', () => { assert.strictEqual(c.hebToEng('בםמדא'), 'const'); assert.strictEqual(c.engToHeb('const'), 'בםמדא'); });
t('round trip all keys', () => { for (const k of Object.keys(c.EN_TO_HE)) assert.strictEqual(c.hebToEng(c.engToHeb(k)), k); });
t('shalom', () => assert.strictEqual(c.engToHeb('akuo'), 'שלום'));
t('detect keywords typed in Hebrew', () => {
  const r = c.scanText("בםמדא x = 1; ןכ (x) { רקאורמ x; } 'יןךק (true) {}");
  assert.deepStrictEqual(r.map(f => f.replacement), ['const', 'if', 'return', 'while']);
});
t('detect identifier from document', () => {
  const r = c.scanText('let counter = 0;\nבםומאקר++;');
  assert.ok(r.some(f => f.replacement === 'counter'));
});
t('real Hebrew comments are not flagged', () => {
  const r = c.scanText('// שלום עולם, גם אם זה עם הרבה מילים בעברית: ספר בית ילד דבר תורה לימוד מה זה');
  assert.deepStrictEqual(r, []);
});
t('English in plain text -> Hebrew', () => {
  const r = c.scanText('hello akuo world ac,', { engToHeb: true });
  assert.deepStrictEqual(r.map(f => f.replacement), ['שלום', 'שבת']);
});
t('English words not flagged', () => {
  const r = c.scanText('The quick brown fox jumps over the lazy dog, again and again.', { engToHeb: true });
  assert.deepStrictEqual(r, []);
});
t('tokenAt', () => {
  assert.deepStrictEqual(c.tokenAt('x בםמדא y', 7), { start: 2, end: 7, text: 'בםמדא' });
  assert.strictEqual(c.tokenAt('foo akuo', 8).text, 'akuo');
});
t('mixed Hebrew + shifted capitals', () => assert.strictEqual(c.hebToEng('צטVשר'), 'myVar'));
console.log(`\n${n} tests passed`);
