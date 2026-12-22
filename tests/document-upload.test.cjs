const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
function harness({ uploadFails = false, completionFailures = 0 } = {}) {
  const calls = [], forms = [], exports = {};
  let completions = 0;
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/features/people/upload-document.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, Error, AbortSignal,
    FormData: class { constructor() { this.fields = []; forms.push(this.fields); } append(...field) { this.fields.push(field); } },
    require: () => ({ userApi: async (path, init) => {
      const body = JSON.parse(init.body); calls.push({ path, method: init.method, body });
      if (path === '/documents/upload-url') return { url: 'https://signed-upload.example', fields: { key: 'users/employee/key', policy: 'signed-policy' }, object_key: 'users/employee/key' };
      if (++completions <= completionFailures) throw new Error('Completion response lost');
      return { document_id: 'saved', version: 1, uploaded_at: '2026-12-21' };
    } }),
    fetch: async (url, init) => { calls.push({ url, init }); if (uploadFails) throw new Error('Upload response lost'); return { ok: true }; },
  });
  return { api: exports, calls, forms };
}
const file = { name: 'evidence.pdf', type: 'application/pdf', size: 50 };

test('PDF upload keeps signed S3 fields and completes with the same employee/type/object key', async () => {
  const h = harness(); const saved = await h.api.uploadDocument('employee', 'Resume', file);
  assert.equal(saved.document_id, 'saved');
  assert.equal(h.calls[0].path, '/documents/upload-url');
  assert.equal(h.calls[1].url, 'https://signed-upload.example');
  assert.equal(h.calls[2].path, '/documents/complete-upload');
  assert.equal(h.calls[2].body.object_key, 'users/employee/key');
  assert.equal(h.calls[2].body.user_id, 'employee');
  assert.equal(h.calls[2].body.document_type, 'Resume');
  assert.deepEqual(h.forms[0], [['key', 'users/employee/key'], ['policy', 'signed-policy'], ['file', file]]);
});

test('uncertain S3 response checks completion instead of creating another upload', async () => {
  const h = harness({ uploadFails: true });
  assert.equal((await h.api.uploadDocument('employee', 'Resume', file)).document_id, 'saved');
  assert.equal(h.calls.filter(call => call.path === '/documents/upload-url').length, 1);
  assert.equal(h.calls.filter(call => call.path === '/documents/complete-upload').length, 1);
});

test('lost completion response retries idempotently without uploading again', async () => {
  const h = harness({ completionFailures: 1 });
  await h.api.uploadDocument('employee', 'Resume', file);
  const completions = h.calls.filter(call => call.path === '/documents/complete-upload');
  assert.equal(completions.length, 2); assert.deepEqual(completions[0].body, completions[1].body);
  assert.equal(h.calls.filter(call => call.url).length, 1);
});

test('invalid PDFs are rejected locally and failed completion remains visible', async () => {
  const h = harness({ completionFailures: 2 });
  assert.ok(h.api.validatePdf({ ...file, type: 'text/plain' }));
  assert.ok(h.api.validatePdf({ ...file, size: 10 * 1024 * 1024 }));
  assert.ok(h.api.validatePdf({ ...file, size: 0 }));
  assert.equal(h.api.validatePdf(file), null);
  await assert.rejects(h.api.uploadDocument('employee', 'Resume', { ...file, name: 'bad.exe' }), /Select a PDF/);
  assert.equal(h.calls.length, 0);
  await assert.rejects(h.api.uploadDocument('employee', 'Resume', file), /Completion response lost/);
});
