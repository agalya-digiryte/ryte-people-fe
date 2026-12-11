const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const calls = [];
const attendance = { work_date: "2026-12-11", record: { status: "On leave" } };
const context = { exports: {}, require: () => ({ userApi: async (path, options) => { calls.push({ path, options }); return attendance; } }) };
const code = ts.transpileModule(fs.readFileSync("src/features/attendance/attendance-api.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
vm.runInNewContext(code, context);
(async () => {
  const result = await context.exports.getToday();
  assert.equal(result, attendance);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, "/attendance/me");
  assert.equal(calls[0].options.cache, "no-store");
  console.log("Today's attendance uses the fresh backend response without a separate leave request.");
})().catch(error => { console.error(error); process.exit(1); });
