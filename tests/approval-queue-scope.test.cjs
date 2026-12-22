const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');
const state = { exports: {} }, calls = [];
let acknowledgeScope = true;
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/features/leave/leave-api.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
  exports: state.exports,
  require: () => ({ userApi: async path => { calls.push(path); return { requests: [], ...(acknowledgeScope ? { scope: path.includes('organization') ? 'organization' : 'assigned' } : {}) }; } })
});
(async () => {
  await state.exports.leaveApprovalQueue(true);
  assert.equal(calls.pop(), '/approvals/leave?scope=organization');
  acknowledgeScope = false;
  await assert.rejects(state.exports.leaveApprovalQueue(true), /Deploy the latest backend/);
  await state.exports.leaveApprovalQueue();
  assert.equal(calls.pop(), '/approvals/leave');
  console.log('Organisation queue scope is acknowledged; older backends cannot silently hide pending requests.');
})().catch(error => { console.error(error); process.exitCode = 1; });
