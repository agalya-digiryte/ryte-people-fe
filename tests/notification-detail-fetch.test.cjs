const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');
function compile(path, imports) {
  const state = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports: state.exports, require: imports, console, Intl, Date, URLSearchParams, structuredClone, window: { setInterval: () => 1, clearInterval() {} }, document: { hidden: false } }, { filename: path });
  return state.exports;
}
const paths = compile('src/features/notifications/notification-request.ts', () => ({}));
async function exercise(componentPath, componentName, kind) {
  const effects = [], calls = [];
  const noop = () => {};
  const target = { request_type: kind, request_user_id: 'employee', request_id: 'one', work_date: '2026-12-18', needs_action: true, token: 1 };
  const record = { user_id: 'employee', request_id: 'one', employee: 'Employee', leave_type: 'Paid leave', start_date: '2026-12-18', end_date: '2026-12-18', days: 1, day_parts: { '2026-12-18': 'full' }, status: 'Pending', reason: 'Test', created_at: '2026-12-17T10:00:00Z', planned_date: '2026-12-18', planned_hours: 8 };
  const hooks = { useEffect: fn => effects.push(fn), useState: initial => [typeof initial === 'function' ? initial() : initial, noop], useRef: current => ({ current }), useMemo: fn => fn() };
  const unexpected = new Proxy({}, { get: (_, name) => (...args) => { throw new Error(`Unexpected module call: ${String(name)}`); } });
  const module = compile(componentPath, name => {
    if (name === 'react') return hooks;
    if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
    if (name.endsWith('notification-request')) return paths;
    if (name.endsWith('user-api')) return { userApi: async path => { calls.push(path); return { request: record, correction: { ...record, correction_id: 'one', check_in: '2026-12-18T04:00:00Z', check_out: '2026-12-18T13:00:00Z', time_zone: 'Asia/Kolkata' } }; } };
    if (name.endsWith('use-visible-refresh')) return { useVisibleRefresh: active => { assert.equal(active, false); return 0; } };
    if (name.endsWith('attendance-api')) return { isDuringHalfDayLeave: () => false, checkInWithinSchedule: () => false, workedMilliseconds: () => 0, allPages: () => { throw new Error('Unrelated attendance list was loaded'); } };
    if (name.endsWith('workspace-back')) return { useWorkspaceBack: noop };
    if (name.endsWith('approval-types')) return { approverChain: () => [] };
    if (name.endsWith('toast')) return { showToast: noop };
    if (name.endsWith('leave-api') || name.endsWith('settings-api')) return unexpected;
    return new Proxy({}, { get: () => noop });
  });
  module[componentName]({ notificationTarget: target, role: 'admin', today: null, refresh: noop, toggle: noop, approvalOnly: true, onPendingCountChange: noop, onBack: noop, active: true,
    view: 'approvals', pageActive: true, canReviewApprovals: true, approvalRule: {}, leaveRequests: [], setLeaveRequests: noop, ledger: [], setLedger: noop, festiveLeaveCounts: { india: 2, uk: 2 }, leavePolicies: { india: {}, uk: {}, consultant: {} } });
  for (const effect of effects) effect();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, kind === 'attendance' && componentName === 'LeavePage' ? [] : [paths.notificationRequestPath(target)]);
}
(async () => {
  await exercise('src/features/attendance/attendance-connected.tsx', 'AttendanceConnected', 'attendance');
  await exercise('src/features/leave/leave-page.tsx', 'LeavePage', 'attendance');
  await exercise('src/features/leave/leave-page.tsx', 'LeavePage', 'leave');
  await exercise('src/features/leave/leave-page.tsx', 'LeavePage', 'comp-off');
  assert.equal(paths.notificationRequestPath({ request_type: 'leave', request_user_id: 'a/b', request_id: 'x?y' }), '/leave/requests/a%2Fb/x%3Fy');
  assert.throws(() => paths.notificationRequestPath({ request_type: 'attendance', request_user_id: 'a', request_id: 'b' }), /missing its attendance date/);
  console.log('Notification detail effects call only the selected detail endpoint, with no module list or policy reads.');
})().catch(error => { console.error(error); process.exitCode = 1; });
