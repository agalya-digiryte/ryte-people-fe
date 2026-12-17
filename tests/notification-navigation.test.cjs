const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");
const vm = require("node:vm");
const moduleState = { exports: {} };
const source = fs.readFileSync("src/features/notifications/notification-navigation.ts", "utf8");
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: moduleState.exports });
const destination = moduleState.exports.notificationDestination;
for (const type of ["leave", "comp-off"]) {
  assert.equal(destination(type, true, true, false), "Approvals");
  assert.equal(destination(type, false, true, true), "Leave & holidays");
  assert.equal(destination(type, true, false, false), "Leave & holidays");
}
assert.equal(destination("attendance", true, true, true), "Approvals");
assert.equal(destination("attendance", false, true, true), "Attendance");
assert.equal(destination("attendance", true, true, false), "Attendance");
assert.equal(moduleState.exports.emailRequestDestination("employee", "employee"), "Leave & holidays");
assert.equal(moduleState.exports.emailRequestDestination("employee", "approver"), "Approvals");
console.log("Notification destinations respect request type, action and review access.");
