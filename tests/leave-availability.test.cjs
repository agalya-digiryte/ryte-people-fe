const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const output = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/features/leave/leave-availability.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: output });
const available = output.leaveAvailability;
const day = "2026-12-18";
const booking = (part, status = "Approved") => ({ kind: "leave", status, startDate: day, endDate: day, dayParts: { [day]: part } });
for (const status of ["Approved", "Awaiting approval", "Pending"]) {
  const first = available(day, [booking("first", status)]);
  assert.equal(first.full, false); assert.equal(first.first, false); assert.equal(first.second, true); assert.equal(first.disabled, false);
  const second = available(day, [booking("second", status)]);
  assert.equal(second.first, true); assert.equal(second.second, false);
  assert.equal(available(day, [booking("full", status)]).disabled, true);
}
assert.equal(available(day, [booking("first"), booking("second")]).disabled, true);
for (const status of ["Rejected", "Cancelled", "Withdrawn"]) assert.equal(available(day, [booking("full", status)]).full, true);
assert.equal(available(day, [], false).disabled, true);
assert.equal(available(day, [{ kind: "leave", status: "Approved", startDate: day, endDate: day }]).disabled, true);
assert.equal(available("2026-12-19", [booking("full")]).full, true);
console.log("Leave availability covers full days, both halves, pending, approved and non-working dates.");
