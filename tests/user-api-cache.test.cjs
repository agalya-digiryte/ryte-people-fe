const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

let now = 0, calls = 0, token = "first", events = [];
class Clock extends Date { static now() { return now; } }
class CustomEvent { constructor(type, options) { this.type = type; this.detail = options.detail; } }
const context = {
  exports: {}, process, Headers, AbortSignal, structuredClone, Date: Clock, CustomEvent,
  window: { dispatchEvent: event => events.push(event) },
  require: () => ({ fetchAuthSession: async () => ({ tokens: { idToken: token } }) }),
  fetch: async () => ({ ok: true, json: async () => ({ value: ++calls }) }),
};
const code = ts.transpileModule(fs.readFileSync("src/lib/user-api.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
vm.runInNewContext(code, context);
(async () => {
  const api = context.exports.userApi;
  const original = await api("/leave/requests"); original.value = -1;
  assert.equal((await api("/leave/requests")).value, 1);
  await api("/settings/holidays?country=India");
  now = 11_000; await api("/leave/requests"); await api("/settings/holidays?country=India");
  assert.equal(calls, 3, "leave expires before holiday data");
  await api("/leave/requests", { method: "POST" });
  assert.equal(events[0].detail, "/leave/requests");
  await api("/settings/holidays?country=India"); assert.equal(calls, 5, "writes invalidate cache");
  token = "second"; await api("/settings/holidays?country=India"); assert.equal(calls, 6, "cache is account scoped");
  await api("/leave/requests", { cache: "no-store" }); await api("/leave/requests", { cache: "no-store" });
  assert.equal(calls, 8, "no-store bypasses cache");
  const [left, right] = await Promise.all([api("/leave/balances"), api("/leave/balances")]);
  assert.equal(calls, 9, "concurrent matching requests share one fetch");
  left.value = -1; assert.equal(right.value, 9, "deduplicated callers receive independent values");
  await api("/approvals/leave");
  now += 20_000; await api("/approvals/leave"); assert.equal(calls, 10, "approval data is reused during its freshness window");
  now += 11_000; await api("/approvals/leave"); assert.equal(calls, 11, "approval data is refreshed after expiry");
  await Promise.all([api("/attendance/me", { cache: "no-store" }), api("/attendance/me", { cache: "no-store" })]);
  assert.equal(calls, 12, "simultaneous fresh attendance reads share one request");
  await api("/attendance/me", { cache: "no-store" });
  assert.equal(calls, 13, "later attendance reads remain fresh");
  console.log("Cache freshness, isolation, invalidation and refresh event passed.");
})().catch(error => { console.error(error); process.exit(1); });
