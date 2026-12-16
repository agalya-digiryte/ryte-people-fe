const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const output = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/features/notifications/notification-copy.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: output });
const copy = output.notificationCopy;
const base = { request_type: "leave", needs_action: true, requester_name: "Priya", created_at: "2026-12-15T10:00:00Z", event_type: "submitted", request_summary: { leave_type: "Paid leave", start_date: "2026-12-17", end_date: "2026-12-18", days: 2 } };
const result = copy(base, Date.parse("2026-12-15T10:05:00Z"));
assert.equal(result.title, "New leave request");
assert.equal(result.message, "Priya requested 2 days of Paid leave (17 Dec – 18 Dec).");
assert.equal(result.relative, "5 min ago");
assert.equal(result.status, "Pending approval");
for (const type of ["leave", "attendance", "comp-off"]) {
 for (const event of ["approved", "rejected"]) {
  const result = copy({ ...base, request_type: type, needs_action: false, event_type: event, request_summary: { work_date: "2026-12-14", planned_date: "2026-12-14" } });
  assert.ok(result.title.endsWith(event)); assert.ok(result.message.startsWith("Your ")); assert.equal(result.status, "");
 }
}
assert.ok(!copy({ ...base, request_summary: undefined }).message.includes("undefined"));
const half = copy({ ...base, request_summary: { ...base.request_summary, days: 0.5, start_date: "2026-12-18", end_date: "2026-12-19", day_parts: { "2026-12-18": "first" } } });
assert.equal(half.message, "Priya requested 0.5 days of Paid leave (18 Dec).");
const separate = copy({ ...base, request_summary: { ...base.request_summary, day_parts: { "2026-12-17": "full", "2026-12-19": "second" } } });
assert.ok(separate.message.includes("(17 Dec, 19 Dec)"));
console.log("Review summaries, dates, relative time and requester outcomes passed.");
