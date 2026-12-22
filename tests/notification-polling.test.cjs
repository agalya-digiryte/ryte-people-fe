const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness() {
  let index = 0, effects = [], now = 100000;
  const slots = [], calls = [], timers = new Set(), listeners = new Set();
  const document = { hidden: false, addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  const react = {
    useState(initial) { const i = index++; slots[i] ??= { value: initial }; return [slots[i].value, value => { slots[i].value = typeof value === 'function' ? value(slots[i].value) : value; }]; },
    useRef(current) { const i = index++; return slots[i] ??= { current }; },
    useCallback(fn, deps) { const i = index++; const old = slots[i]; if (!old || deps.some((dep, j) => dep !== old.deps[j])) slots[i] = { fn, deps }; return slots[i].fn; },
    useEffect(fn, deps) { const i = index++; const old = slots[i]; if (!old || deps.some((dep, j) => dep !== old.deps[j])) { effects.push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; }); } },
  };
  const exports = {};
  const userApi = (path, options) => new Promise((resolve, reject) => calls.push({ path, options, resolve, reject }));
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/features/notifications/live-inbox.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, require: name => name === 'react' ? react : name.endsWith('user-api') ? { userApi } : {},
    Error, document, window: { setInterval: fn => { timers.add(fn); return fn; }, clearInterval: fn => timers.delete(fn) }, Date: class extends Date { static now() { return now; } },
  });
  return { calls, document, render(open = false, paused = false) { index = 0; const result = exports.useInbox(open, paused); const pending = effects; effects = []; pending.forEach(fn => fn()); return result; }, poll() { now += 15001; timers.forEach(fn => fn()); }, visible() { listeners.forEach(fn => fn()); } };
}
const item = { id: 'one', read_at: undefined };
const page = { notifications: [item], unread_count: 2, next_cursor: 'older' };

test('bell uses only count, inbox loads full once, Retry and visibility share pending requests', async () => {
  const h = harness(); let inbox = h.render();
  assert.equal(h.calls[0].path, '/notifications/unread-count');
  h.visible(); const retry = inbox.refresh(); assert.equal(h.calls.length, 1);
  h.calls[0].resolve({ unread_count: 2 }); await retry; await tick();
  inbox = h.render(); assert.equal(inbox.page.unread_count, 2); assert.equal(inbox.page.notifications.length, 0);
  inbox = h.render(true); assert.equal(h.calls[1].path, '/notifications');
  h.visible(); assert.equal(h.calls.length, 2);
  h.calls[1].resolve(page); await tick();
  h.render(false); h.poll(); assert.equal(h.calls[2].path, '/notifications/unread-count');
  h.calls[2].resolve({ unread_count: 3 }); await tick();
  inbox = h.render(false); assert.equal(inbox.page.notifications.length, 1); assert.equal(inbox.page.unread_count, 3);
});

test('read deduplication prevents stale count responses from undoing local read', async () => {
  const h = harness(); h.render(true); h.calls[0].resolve(page); await tick();
  let inbox = h.render(true); h.poll(); assert.equal(h.calls[1].path, '/notifications');
  const read = inbox.read('one'), duplicate = inbox.read('one');
  assert.equal(h.calls.length, 3); assert.equal(h.calls[2].options.method, 'PATCH');
  h.calls[1].resolve(page); h.calls[2].resolve({ read: true }); await Promise.all([read, duplicate]); await tick();
  inbox = h.render(true); assert.equal(inbox.page.unread_count, 1); assert.ok(inbox.page.notifications[0].read_at);
  await inbox.read('one'); assert.equal(h.calls.length, 3);
});

test('hidden and paused views do not poll; pagination appends without duplicates', async () => {
  const h = harness(); h.render(true); h.calls[0].resolve(page); await tick();
  let inbox = h.render(true); const more = inbox.more(), duplicate = inbox.more();
  assert.equal(h.calls[1].path, '/notifications?cursor=older'); assert.equal(h.calls.length, 2);
  h.calls[1].resolve({ ...page, notifications: [item, { id: 'two' }], next_cursor: null }); await Promise.all([more, duplicate]);
  inbox = h.render(true); assert.equal(inbox.page.notifications.length, 2); assert.equal(inbox.page.next_cursor, null);
  h.document.hidden = true; h.poll(); assert.equal(h.calls.length, 2);
  h.document.hidden = false; h.render(false, true); h.poll(); assert.equal(h.calls.length, 2);
  h.render(false, false); assert.equal(h.calls[2].path, '/notifications/unread-count');
  h.calls[2].resolve({ unread_count: 2 }); await tick();
});

test('failed requests remain retryable', async () => {
  const h = harness(); h.render(); h.calls[0].reject(new Error('Offline')); await tick();
  const inbox = h.render(); assert.equal(inbox.error, 'Offline');
  const retry = inbox.refresh(); h.calls[1].resolve({ unread_count: 4 }); await retry;
  assert.equal(h.render().error, '');
});

test('opening the inbox during a count request queues exactly one full-page load', async () => {
  const h = harness(); h.render(); h.render(true); h.visible();
  assert.equal(h.calls.length, 1);
  h.calls[0].resolve({ unread_count: 2 }); await tick();
  assert.equal(h.calls.length, 2); assert.equal(h.calls[1].path, '/notifications');
  h.calls[1].resolve(page); await tick();
  assert.equal(h.render(true).page.notifications.length, 1);
});

test('concurrent Retry and visibility do not retry a failed pending request twice', async () => {
  const h = harness(); const inbox = h.render();
  const one = inbox.refresh(), two = inbox.refresh(); h.visible();
  h.calls[0].reject(new Error('Offline')); await Promise.all([one, two]); await tick();
  assert.equal(h.calls.length, 1);
  const retry = inbox.refresh(); assert.equal(h.calls.length, 2);
  h.calls[1].resolve({ unread_count: 2 }); await retry;
});
