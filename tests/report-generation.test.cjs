const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const ts = require('typescript');
function load(path, imports, extra = {}) {
  const state = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports: state.exports, require: imports, console, URLSearchParams, ...extra });
  return state.exports;
}
(async () => {
  const preview = { title: 'Attendance', columns: ['Date'], rows: [['2026-12-01']], total: 1, next_offset: null };
  const calls = [], downloads = [];
  let link;
  const api = load('src/features/reports/reports-api.ts', () => ({ userApi: async (path, init) => { calls.push([path, init]); return { report: preview, file_base64: Buffer.from('%PDF-test').toString('base64'), content_type: 'application/pdf' }; } }), {
    atob: value => Buffer.from(value, 'base64').toString('binary'), Blob,
    URL: { createObjectURL: blob => { downloads.push(blob); return 'blob:test'; }, revokeObjectURL() {} },
    window: { setTimeout() {} }, document: { createElement: () => (link = { click() {}, remove() {} }), body: { appendChild() {} } }
  });
  const filters = { start_date: '2026-12-01', end_date: '2026-12-21', scope: 'me' };
  assert.equal(await api.downloadReport('attendance', filters, 'pdf'), preview);
  assert.equal(calls.length, 1);
  assert.match(calls[0][0], /^\/reports\/attendance\/export\?/);
  assert.match(calls[0][0], /include_preview=true/);
  assert.equal(calls[0][1].cache, 'no-store');
  assert.equal(await downloads[0].text(), '%PDF-test');
  assert.equal(link.download, 'ryte-attendance-2026-12-01-2026-12-21.pdf');
  await api.downloadReport('attendance', filters, 'pdf', () => false);
  assert.equal(downloads.length, 1, 'changing filters must suppress a stale download');

  const generateCalls = [];
  const page = load('src/features/reports/reports-page.tsx', name => {
    if (name === 'react') return { useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}], useEffect() {}, useRef: current => ({ current }) };
    if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
    if (name.endsWith('reports-api')) return { downloadReport: async () => { generateCalls.push('export'); return preview; }, getReport: async () => { generateCalls.push('duplicate-preview'); return preview; } };
    return new Proxy({}, { get: () => () => {} });
  });
  const tree = page.ReportsPage({ role: 'employee' });
  function find(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'button' && node.props.className?.includes('report-generate-button')) return node;
    for (const child of [node.props?.children].flat(Infinity)) { const result = find(child); if (result) return result; }
  }
  find(tree).props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(generateCalls, ['export']);
  console.log('Generate uses one fresh export request for preview and file; stale downloads are suppressed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
