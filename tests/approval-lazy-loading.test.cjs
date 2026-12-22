const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');
async function run(overrides = {}, role = 'admin', view = 'approvals', active = true) {
  const effects = [], calls = [];
  const noop = () => {};
  const source = fs.readFileSync('src/features/leave/leave-page.tsx', 'utf8');
  const instrument = context => root => {
    function visit(node) {
      if (ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name) && node.initializer && ts.isCallExpression(node.initializer) && ts.isIdentifier(node.initializer.expression) && node.initializer.expression.text === 'useState') {
        const name = node.name.elements[0].name.text;
        return ts.factory.updateVariableDeclaration(node, node.name, node.exclamationToken, node.type, ts.factory.createCallExpression(ts.factory.createIdentifier('__state'), undefined, [ts.factory.createStringLiteral(name), ...node.initializer.arguments]));
      }
      return ts.visitEachChild(node, visit, context);
    }
    return ts.visitNode(root, visit);
  };
  const state = { exports: {} };
  const api = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, args]); return Promise.resolve({ requests: [], balances: {}, year: 2026, people: [], holidays: [] }); } });
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, transformers: { before: [instrument] } }).outputText, {
    exports: state.exports, console, Intl, Date,
    __state: (name, initial) => [name in overrides ? overrides[name] : typeof initial === 'function' ? initial() : initial, noop],
    require: name => {
      if (name === 'react') return { useState: () => { throw new Error('uninstrumented state'); }, useEffect: fn => effects.push(fn), useRef: current => ({ current }), useMemo: fn => fn() };
      if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
      if (name.endsWith('leave-api') || name.endsWith('settings-api')) return api;
      if (name.endsWith('user-api')) return { userApi: path => { throw new Error(`Unexpected fetch: ${path}`); } };
      if (name.endsWith('use-visible-refresh')) return { useVisibleRefresh: () => 0 };
      if (name.endsWith('approval-types')) return { approverChain: () => [] };
      return new Proxy({}, { get: () => noop });
    },
  });
  state.exports.LeavePage({ role, view, pageActive: active, currentUserId: 'viewer', canReviewApprovals: true, approvalRule: {}, leaveRequests: [], setLeaveRequests: noop, ledger: [], setLedger: noop, festiveLeaveCounts: { india: 2, uk: 2 }, leavePolicies: { india: {}, uk: {}, consultant: {} } });
  for (const effect of effects) effect();
  await new Promise(resolve => setImmediate(resolve));
  return calls;
}
(async () => {
  let calls = await run();
  assert.deepEqual(calls.map(call => call[0]), ['leaveApprovalQueue']);
  assert.equal(calls[0][1][0], true, 'admins retain organisation pending visibility');
  calls = await run({}, 'employee');
  assert.deepEqual(calls.map(call => call[0]), ['leaveApprovalQueue']);
  assert.equal(calls[0][1][0], false, 'assigned approvers keep their own queue');
  assert.deepEqual((await run({ activeApprovalTab: 'comp-off' })).map(call => call[0]), ['compApprovalQueue']);
  assert.deepEqual((await run({ activeApprovalTab: 'attendance' })).map(call => call[0]), []);
  assert.deepEqual((await run({ approvalHistoryOpen: true })).map(call => call[0]), ['allLeaveRecords']);
  assert.deepEqual((await run({ approvalHistoryOpen: true }, 'employee')).map(call => call[0]), ['leaveApprovalHistory']);
  assert.deepEqual((await run({ activeApprovalTab: 'comp-off', compApprovalTab: 'history' })).map(call => call[0]), ['compApprovalHistory']);
  assert.deepEqual((await run({}, 'admin', 'approvals', false)).map(call => call[0]), []);
  assert.deepEqual((await run({}, 'admin', 'leave')).map(call => call[0]).sort(), ['getSettingsPolicy', 'leaveBalances', 'myCompRequests', 'myLeaveRequests'].sort());
  console.log('Approval tabs fetch only their own queue; histories load only when opened; personal leave loading stays intact.');
})().catch(error => { console.error(error); process.exitCode = 1; });
