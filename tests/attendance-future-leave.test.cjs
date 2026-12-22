const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const output = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/features/attendance/attendance-api.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: output, require: () => ({}), Intl, Date });
const record = { work_date: '2026-12-18', schedule: {timeZone:'Asia/Kolkata'}, sessions: [], half_day_leave: {part:'first', start:'2026-12-18T09:00:00+05:30', end:'2026-12-18T13:30:00+05:30'} };
const now = Date.parse('2026-12-17T10:00:00Z');
assert.equal(output.halfDayAttendanceStatus(record, now), '9:00 AM–1:30 PM · On leave');
assert.equal(output.halfDayAttendanceStatus({...record, half_day_leave:{part:'second'}}, now), 'Second half on leave');
assert.equal(output.halfDayAttendanceStatus({...record, work_date:'2026-12-16'}, now), 'First half leave · Second half absent');
console.log('Future half-day leave and historical attendance statuses passed.');

assert.equal(output.halfDayLeaveLabel(record), '9:00 AM–1:30 PM · On leave');
assert.equal(output.halfDayLeaveLabel({...record, half_day_leave:{part:'second', start:'2026-12-18T13:30:00+05:30', end:'2026-12-18T18:00:00+05:30'}}), '1:30 PM–6:00 PM · On leave');
