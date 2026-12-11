import { showToast } from "@/components/toast";
import { useEffect, useRef, useState } from "react";
import { DateInput } from "@/components/date-input";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import { downloadReport, getReport, type ReportData, type ReportFilters, type ReportType } from "@/features/reports/reports-api";
import { userApi } from "@/lib/user-api";

const labels: Record<ReportType, string> = { attendance: "Attendance", employment: "Employment records", leave: "Leave balances", approvals: "Approvals" };
type ReportEmployee = { user_id: string; employee_id?: string; legal_name?: string; email?: string; account_access?: string; designation?: string; team?: string; department?: string };
function roleLabel(employee: ReportEmployee) {
  if (employee.designation === "Manager" || employee.designation === "Leadership Team") return employee.designation;
  return employee.account_access === "Admin" ? "Admin" : "Employee";
}
function localDate(value: Date) { return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`; }

export function ReportsPage({ role }: { role: PreviewRole; onNavigate: (page: string) => void }) {
  const isAdmin = role === "admin" || role === "super-admin";
  const [scope, setScope] = useState<"me" | "organization">("me");
  const [type, setType] = useState<ReportType>("attendance");
  const [start, setStart] = useState(() => { const now = new Date(); return localDate(new Date(now.getFullYear(), now.getMonth(), 1)); });
  const [end, setEnd] = useState(() => localDate(new Date()));
  const [month, setMonth] = useState(() => localDate(new Date()).slice(0, 7));
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [designationFilter, setDesignationFilter] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const [employees, setEmployees] = useState<ReportEmployee[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [employeesError, setEmployeesError] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [offset, setOffset] = useState(0);
  const [exportFormat, setExportFormat] = useState<"pdf" | "xlsx">("pdf");
  const [busyReports, setBusyReports] = useState<Record<string, "report" | "export">>({});
  const reportKey = `${scope}:${type}`;
  const busyAction = busyReports[reportKey];
  const busy = Boolean(busyAction);
  const [error, setError] = useState("");
  const setNotice = showToast;
  const generation = useRef(0);
  const monthlyAttendance = scope === "organization" && type === "attendance";
  const monthParts = /^(\d{4})-(\d{2})$/.exec(month);
  const monthEnd = monthParts && Number(monthParts[2]) >= 1 && Number(monthParts[2]) <= 12
    ? `${month}-${String(new Date(Number(monthParts[1]), Number(monthParts[2]), 0).getDate()).padStart(2, "0")}` : "";
  const reportStart = monthlyAttendance ? (monthEnd ? `${month}-01` : "") : start;
  const reportEnd = monthlyAttendance ? monthEnd : end;
  const filters: ReportFilters = { start_date: reportStart, end_date: reportEnd, scope,
    ...(scope === "organization" && employeeFilter ? { employee: employeeFilter } : {}),
    ...(scope === "organization" && designationFilter ? { designation: designationFilter } : {}),
    ...(scope === "organization" && teamFilter ? { team: teamFilter } : {}) };
  const designations = [...new Set(employees.map(roleLabel))].sort();
  const teams = [...new Set(employees.map(employee => employee.team || employee.department || "").filter(Boolean))].sort();
  const valid = Boolean(reportStart && reportEnd && reportEnd >= reportStart && Date.parse(`${reportEnd}T00:00:00Z`) - Date.parse(`${reportStart}T00:00:00Z`) <= 365 * 86400000);
  function reset() { generation.current++; setData(null); setOffset(0); setError(""); setNotice(""); }
  useEffect(() => {
    if (!isAdmin || scope !== "organization") return;
    let active = true;
    async function loadEmployees() {
      setEmployeesLoading(true); setEmployeesError("");
      try {
        const result: ReportEmployee[] = [];
        let cursor: string | null = null;
        do {
          const page: { users: ReportEmployee[]; next_cursor: string | null } = await userApi(`/user/list-users?scope=directory${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
          result.push(...page.users); cursor = page.next_cursor;
        } while (cursor);
        if (active) setEmployees(result);
      } catch (cause) {
        if (active) setEmployeesError(cause instanceof Error ? cause.message : "Unable to load employees for filters.");
      } finally {
        if (active) setEmployeesLoading(false);
      }
    }
    void loadEmployees();
    return () => { active = false; };
  }, [isAdmin, scope]);
  async function generate(next = 0) {
    if (!valid || busy) return;
    const request = ++generation.current;
    setBusyReports(current => ({ ...current, [reportKey]: "report" })); setError(""); setNotice("");
    try { const result = await getReport(type, filters, next); if (request === generation.current) { setData(result); setOffset(next); } }
    catch (cause) { if (request === generation.current) { setData(null); setError(cause instanceof Error ? cause.message : "Unable to generate report."); } }
    finally { setBusyReports(current => { const updated = { ...current }; delete updated[reportKey]; return updated; }); }
  }
  async function generateAndExport() {
    if (!valid || busy) return;
    const request = ++generation.current;
    setBusyReports(current => ({ ...current, [reportKey]: "export" })); setError("");
    try {
      const [result] = await Promise.all([getReport(type, filters), downloadReport(type, filters, exportFormat)]);
      if (request === generation.current) { setData(result); setOffset(0); }
      if (request === generation.current) setNotice("Your report has been generated and downloaded.");
    }
    catch (cause) { if (request === generation.current) setError(cause instanceof Error ? cause.message : "Unable to generate report."); }
    finally { setBusyReports(current => { const updated = { ...current }; delete updated[reportKey]; return updated; }); }
  }
  return <section className="reports-page reports-simple" aria-labelledby="reports-title">
    <h1 id="reports-title" className="sr-only">Reports</h1>
    <div className="reports-view-tabs" role="group" aria-label="Report access">
      <button type="button" className={scope === "me" ? "selected" : ""} aria-pressed={scope === "me"} onClick={() => { setScope("me"); setType("attendance"); setEmployeeFilter(""); setDesignationFilter(""); setTeamFilter(""); reset(); }}>My reports</button>
      {isAdmin && <button type="button" className={scope === "organization" ? "selected" : ""} aria-pressed={scope === "organization"} onClick={() => { setScope("organization"); setEmployeeFilter(""); setDesignationFilter(""); setTeamFilter(""); reset(); }}>Organisation reports</button>}
    </div>
    <div className="reports-workspace">
      {scope === "organization" && <nav className="report-category-nav" aria-label="Report categories">{(Object.keys(labels) as ReportType[]).map(key => <button type="button" key={key} className={type === key ? "selected" : ""} aria-current={type === key ? "page" : undefined} onClick={() => { setType(key); reset(); }}>{labels[key]}</button>)}</nav>}
      <main className="report-content">
        <div className={`report-filter-bar ${scope === "organization" ? "is-organization" : "is-personal"}`}>
          {monthlyAttendance ? <label className="report-filter"><span>Month</span><input type="month" value={month} onChange={event => { setMonth(event.target.value); reset(); }} required /></label> : <>
            <label className="report-filter"><span>Date from</span><DateInput value={start} onChange={value => { setStart(value); reset(); }} required /></label>
            <label className="report-filter"><span>Date to</span><DateInput value={end} min={start || undefined} onChange={value => { setEnd(value); reset(); }} required /></label>
          </>}
          {scope === "organization" && <>
            <label className="report-filter"><span>Employee</span><select value={employeeFilter} disabled={employeesLoading} onChange={event => { setEmployeeFilter(event.target.value); reset(); }}><option value="">All employees</option>{employees.map(employee => <option key={employee.user_id} value={employee.user_id}>{employee.legal_name || employee.email || employee.employee_id}{employee.employee_id ? ` · ${employee.employee_id}` : ""}</option>)}</select></label>
            <label className="report-filter"><span>Role</span><select value={designationFilter} onChange={event => { setDesignationFilter(event.target.value); reset(); }}><option value="">All roles</option>{designations.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="report-filter"><span>Team / department</span><select value={teamFilter} onChange={event => { setTeamFilter(event.target.value); reset(); }}><option value="">All teams</option>{teams.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
          </>}
          <label className="report-filter report-export-format"><span>Format</span><select value={exportFormat} onChange={event => setExportFormat(event.target.value as "pdf" | "xlsx")} aria-label="Export format"><option value="pdf">PDF</option><option value="xlsx">Excel</option></select></label>
          <button type="button" className="button button-primary report-generate-button" disabled={!valid || busy || employeesLoading} onClick={() => void generateAndExport()}>{busyAction === "export" ? "Generating…" : "Generate"}</button>
        </div>
        {employeesError && scope === "organization" && <p className="form-error" role="alert">{employeesError}</p>}
        {!valid && <p className="form-error" role="alert">{monthlyAttendance ? "Choose a valid month." : "Choose a valid date range of no more than 366 days."}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {!data && !error && <div className="report-empty"><h3>No report generated</h3><p>Choose {monthlyAttendance ? "a month" : "a date range"} and generate the report.</p></div>}
        {data && <><div className="report-export-actions"><span>{data.total} {data.total === 1 ? "record" : "records"} · {reportStart} to {reportEnd}</span></div>{monthlyAttendance && <p>P: Present · A: Absent · W: Weekend / day off · PL: Paid leave · FL: Festive leave · LOP: Unpaid leave · H: Holiday · CL: Comp-off</p>}{data.rows.length ? <section className="report-panel"><div className="report-table-wrap" tabIndex={0} aria-label={`${data.title} report`}><table><thead><tr>{data.columns.map(column => <th key={column}>{column}</th>)}</tr></thead><tbody>{data.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, index) => <td key={index}>{cell || "—"}</td>)}</tr>)}</tbody></table></div></section> : <div className="report-empty"><h3>No records for this period</h3><p>Choose another {monthlyAttendance ? "month" : "date range"}.</p></div>}{data.total > 100 && <div className="report-generation-actions"><button className="button button-secondary" type="button" disabled={busy || offset === 0} onClick={() => void generate(Math.max(0, offset - 100))}>Previous</button><span>{offset + 1}–{Math.min(offset + 100, data.total)} of {data.total}</span><button className="button button-secondary" type="button" disabled={busy || data.next_offset == null} onClick={() => void generate(data.next_offset ?? 0)}>Next</button></div>}</>}
      </main>
    </div>
  </section>;
}
