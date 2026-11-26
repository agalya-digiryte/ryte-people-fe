
import { useState } from "react";
import { Icon } from "@/components/icon";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import { sharedLegalEntityName } from "@/features/people/employment-config";

type AttendanceRecord = {
  id: string;
  employee: string;
  designation: "Employee" | "Manager" | "Leadership Team";
  department: string;
  country: string;
  date: string;
  checkIn: string;
  checkOut: string;
};
type ReportRow = { dateValue: string; values: string[] };
type Dataset = { title: string; columns: string[]; rows: ReportRow[] };
type ReportView = "personal" | "scope" | "organization";
type OrganizationReport = "attendance" | "movement" | "leave" | "approvals";
type ExportEvent = { id: string; actor: string; report: string; format: string; exportedAt: string };

const currentUser = "Alex Lee";

const attendanceRecords: AttendanceRecord[] = [
  { id: "alex-19", employee: "Alex Lee", designation: "Employee", department: "Product & Design", country: "India", date: "2026-11-19", checkIn: "09:06", checkOut: "" },
  { id: "alex-18", employee: "Alex Lee", designation: "Employee", department: "Product & Design", country: "India", date: "2026-11-18", checkIn: "09:03", checkOut: "17:25" },
  { id: "alex-17", employee: "Alex Lee", designation: "Employee", department: "Product & Design", country: "India", date: "2026-11-17", checkIn: "09:00", checkOut: "16:45" },
  { id: "alex-16", employee: "Alex Lee", designation: "Employee", department: "Product & Design", country: "India", date: "2026-11-16", checkIn: "09:02", checkOut: "17:44" },
  { id: "jordan-19", employee: "Jordan Morgan", designation: "Manager", department: "Development and Operations Team", country: "India", date: "2026-11-19", checkIn: "08:55", checkOut: "17:45" },
  { id: "maya-18", employee: "Maya Patel", designation: "Employee", department: "Development Team", country: "India", date: "2026-11-18", checkIn: "09:03", checkOut: "" },
  { id: "sam-19", employee: "Sam Kim", designation: "Leadership Team", department: "Management Team", country: "India", date: "2026-11-19", checkIn: "09:10", checkOut: "18:20" },
  { id: "erin-19", employee: "Erin Brooks", designation: "Employee", department: "Marketing Team", country: "United Kingdom", date: "2026-11-19", checkIn: "09:04", checkOut: "17:50" },
];

const departments = [...new Set(attendanceRecords.map(record => record.department))];

const movementDataset: Dataset = {
  title: "Employee headcount and movement",
  columns: ["Country", "Employing entity", "Headcount", "Joiners", "Exits"],
  rows: [
    { dateValue: "2026-11-16", values: ["India", sharedLegalEntityName, "42", "2", "1"] },
    { dateValue: "2026-11-16", values: ["United Kingdom", sharedLegalEntityName, "8", "1", "0"] },
  ],
};

const leaveDataset: Dataset = {
  title: "Leave and holiday summary",
  columns: ["Team", "Country", "Approved days", "Pending requests", "Comp-off credits"],
  rows: [
    { dateValue: "2026-11-19", values: ["Product & Design", "India", "8", "2", "1"] },
    { dateValue: "2026-11-18", values: ["Development and Operations Team", "India", "11", "1", "2"] },
    { dateValue: "2026-11-18", values: ["Marketing Team", "United Kingdom", "4", "1", "0"] },
  ],
};

const approvalsDataset: Dataset = {
  title: "Approval activity",
  columns: ["Request", "Employee", "Team", "Type", "Approval route", "Decision", "Status", "Country"],
  rows: [
    { dateValue: "2026-11-20", values: ["LV-240", "Alex Lee", "Product & Design", "Paid leave", "Priya Nair · Stage 1 of 2", "Awaiting decision", "Stage 1 · Pending", "India"] },
    { dateValue: "2026-11-19", values: ["LV-238", "Maya Patel", "Development Team", "Paid leave", "Jordan Morgan · Stage 1 of 1", "Approved", "Complete", "India"] },
    { dateValue: "2026-11-18", values: ["CO-105", "Jordan Morgan", "Development and Operations Team", "Comp-off validation", "Alex Lee · Validation", "Awaiting validation", "Open", "India"] },
  ],
};

function workedMinutes(record: AttendanceRecord) {
  if (!record.checkIn || !record.checkOut) return null;
  const [inHour, inMinute] = record.checkIn.split(":").map(Number);
  const [outHour, outMinute] = record.checkOut.split(":").map(Number);
  const minutes = outHour * 60 + outMinute - (inHour * 60 + inMinute);
  return minutes < 0 ? minutes + 1440 : minutes;
}

function statusFor(record: AttendanceRecord) {
  const minutes = workedMinutes(record);
  if (minutes === null) return "Missing punch";
  return minutes < 480 ? "Half day" : "Present";
}

function durationFor(minutes: number | null) {
  if (minutes === null) return "—";
  return Math.floor(minutes / 60) + "h " + String(minutes % 60).padStart(2, "0") + "m";
}

function attendanceDataset(records: AttendanceRecord[]): Dataset {
  return {
    title: "Attendance history",
    columns: ["Employee", "Team", "Country", "Date", "Check-in", "Check-out", "Hours", "Status"],
    rows: records.map(record => ({
      dateValue: record.date,
      values: [record.employee, record.department, record.country, new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(record.date + "T12:00:00Z")), record.checkIn || "—", record.checkOut || "—", durationFor(workedMinutes(record)), statusFor(record)],
    })),
  };
}

function filterDataset(dataset: Dataset, startDate: string, endDate: string, country: string, department: string, search: string): ReportRow[] {
  return dataset.rows.filter(row => {
    const dateMatches = (!startDate || row.dateValue >= startDate) && (!endDate || row.dateValue <= endDate);
    const countryMatches = country === "All countries" || row.values.some(value => value.toLowerCase().includes(country.toLowerCase()));
    const departmentMatches = department === "All teams" || row.values.some(value => value.toLowerCase().includes(department.toLowerCase()));
    const searchMatches = !search.trim() || row.values.join(" ").toLowerCase().includes(search.trim().toLowerCase());
    return dateMatches && countryMatches && departmentMatches && searchMatches;
  });
}

function describeDateRange(start: string, end: string) {
  if (start === "2026-11-01" && end === "2026-11-30") return "November 2026";
  const formatter = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (start ? formatter.format(new Date(start + "T12:00:00Z")) : "Any date") + " – " + (end ? formatter.format(new Date(end + "T12:00:00Z")) : "Any date");
}

export function ReportsPage({ role }: { role: PreviewRole; onNavigate: (page: string) => void }) {
  const [view, setView] = useState<ReportView>("personal");
  const [organizationReport, setOrganizationReport] = useState<OrganizationReport>("attendance");
  const [startDate, setStartDate] = useState("2026-11-01");
  const [endDate, setEndDate] = useState("2026-11-30");
  const [country, setCountry] = useState("All countries");
  const [department, setDepartment] = useState("All teams");
  const [employee, setEmployee] = useState("All employees");
  const [approver, setApprover] = useState("All approvers");
  const [generated, setGenerated] = useState(false);
  const [exportNotice, setExportNotice] = useState("");

  const isAdmin = role === "admin" || role === "super-admin";
  const hasScopedAttendance = role === "manager" || role === "leadership";
  const tabs = [
    { value: "personal" as const, label: "My reports" },
    ...(hasScopedAttendance ? [{ value: "scope" as const, label: "Scoped attendance" }] : []),
    ...(isAdmin ? [{ value: "organization" as const, label: "Organisation reports" }] : []),
  ];
  const scopedRecords = attendanceRecords.filter(record => view !== "scope" || role === "leadership" || record.designation !== "Leadership Team");
  const selectedAttendance = scopedRecords.filter(record => {
    const personal = view === "personal" ? record.employee === currentUser : true;
    const dateMatch = (!startDate || record.date >= startDate) && (!endDate || record.date <= endDate);
    const countryMatch = country === "All countries" || record.country === country;
    const teamMatch = department === "All teams" || record.department === department;
    const employeeMatch = employee === "All employees" || record.employee === employee;
    return personal && dateMatch && countryMatch && teamMatch && employeeMatch;
  });
  const dataset: Dataset = view === "organization"
    ? organizationReport === "attendance" ? attendanceDataset(attendanceRecords)
      : organizationReport === "movement" ? movementDataset
        : organizationReport === "leave" ? leaveDataset : approvalsDataset
    : attendanceDataset(selectedAttendance);
  let rows = filterDataset(dataset, startDate, endDate, view === "organization" ? country : "All countries", view === "organization" && organizationReport !== "movement" ? department : "All teams", "");
  if (view === "organization" && organizationReport === "attendance" && employee !== "All employees") rows = rows.filter(row => row.values[0] === employee);
  if (view === "organization" && organizationReport === "approvals" && approver !== "All approvers") rows = rows.filter(row => row.values[4].includes(approver));
  if (view !== "organization") rows = dataset.rows;

  const reportTitle = view === "personal" ? "Attendance report" : view === "scope" ? "Scoped attendance report" : dataset.title;
  const resetFilters = () => {
    setStartDate("2026-11-01"); setEndDate("2026-11-30"); setCountry("All countries"); setDepartment("All teams");
    setEmployee("All employees"); setApprover("All approvers"); setGenerated(false); setExportNotice("");
  };
  function generateReport() {
    setGenerated(true);
    setExportNotice("");
  }
  function exportReport() {
    const csvCell = (value: string) => '"' + value.split('"').join('""') + '"';
    const csv = [dataset.columns, ...rows.map(row => row.values)].map(row => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ryte-people-" + reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".csv";
    document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportNotice("Your report export has started.");
  }

  const categoryItems: [OrganizationReport, string][] = [
    ["attendance", "Attendance"], ["movement", "Employment movement"], ["leave", "Leave & holidays"], ["approvals", "Approvals"],
  ];
  return <section className="reports-page reports-simple" aria-labelledby="reports-title">
    <header className="page-heading reports-heading"><div><h1 id="reports-title">Reports<span className="title-period">.</span></h1><p>Generate an attendance or organisation report for a selected period.</p></div></header>
    <div className="reports-view-tabs" role="group" aria-label="Report views">
      {tabs.map(tab => <button key={tab.value} className={view === tab.value ? "selected" : ""} aria-pressed={view === tab.value} onClick={() => { setView(tab.value); resetFilters(); }}>{tab.label}</button>)}
    </div>
    {view === "organization" ? <div className="reports-workspace">
      <nav className="report-category-nav" aria-label="Organisation report categories">{categoryItems.map(([value, label]) => <button key={value} className={organizationReport === value ? "selected" : ""} aria-current={organizationReport === value ? "page" : undefined} onClick={() => { setOrganizationReport(value); setDepartment("All teams"); setEmployee("All employees"); setApprover("All approvers"); setGenerated(false); setExportNotice(""); }}>{label}</button>)}</nav>
      <main className="report-content">
        <header className="report-content-heading"><div><h2>{categoryItems.find(([value]) => value === organizationReport)?.[1]}</h2><p>Choose a time period and generate the report.</p></div></header>
        <ReportFilters startDate={startDate} endDate={endDate} onStart={value => { setStartDate(value); setGenerated(false); }} onEnd={value => { setEndDate(value); setGenerated(false); }} />
        {(organizationReport === "attendance" || organizationReport === "approvals") && <div className="report-controls report-compact-filters">
          {organizationReport === "attendance" && <label className="report-filter"><span>Employee</span><select value={employee} onChange={event => { setEmployee(event.target.value); setGenerated(false); }}><option>All employees</option>{[...new Set(attendanceRecords.map(record => record.employee))].map(name => <option key={name}>{name}</option>)}</select></label>}
          {organizationReport === "approvals" && <label className="report-filter"><span>Approver</span><select value={approver} onChange={event => { setApprover(event.target.value); setGenerated(false); }}><option>All approvers</option>{["Priya Nair", "Jordan Morgan", "Alex Lee"].map(name => <option key={name}>{name}</option>)}</select></label>}
          <label className="report-filter"><span>Country</span><select value={country} onChange={event => { setCountry(event.target.value); setGenerated(false); }}><option>All countries</option><option>India</option><option>United Kingdom</option></select></label>
          {organizationReport === "attendance" && <label className="report-filter"><span>Department</span><select value={department} onChange={event => { setDepartment(event.target.value); setGenerated(false); }}><option>All teams</option>{departments.map(value => <option key={value}>{value}</option>)}</select></label>}
        </div>}
        {organizationReport === "leave" && <div className="report-controls report-compact-filters"><label className="report-filter"><span>Country</span><select value={country} onChange={event => { setCountry(event.target.value); setGenerated(false); }}><option>All countries</option><option>India</option><option>United Kingdom</option></select></label><label className="report-filter"><span>Team</span><select value={department} onChange={event => { setDepartment(event.target.value); setGenerated(false); }}><option>All teams</option>{departments.map(value => <option key={value}>{value}</option>)}</select></label></div>}
        <div className="report-generation-actions"><button className="button button-secondary" onClick={resetFilters}>Reset</button><button className="button button-primary" onClick={generateReport}>Generate report</button></div>
        {generated && <><div className="report-export-actions"><span>{reportTitle} · {describeDateRange(startDate, endDate)}</span><button className="button button-primary" onClick={exportReport} disabled={!rows.length}>Export report</button></div>{exportNotice && <p className="report-export-notice" role="status">{exportNotice}</p>}{rows.length ? <section className="report-panel"><ReportTable dataset={dataset} rows={rows} /></section> : <div className="report-empty"><h3>No records for this period</h3><p>Change the date range or filters and generate the report again.</p></div>}</>}
      </main>
    </div> : <main className="report-content report-personal-content">
      <header className="report-content-heading"><div><h2>{view === "personal" ? "Attendance report" : "Scoped attendance report"}</h2><p>{view === "personal" ? "Generate your attendance report for a selected period." : "Generate attendance for the people within your reporting scope."}</p></div></header>
      <ReportFilters startDate={startDate} endDate={endDate} onStart={value => { setStartDate(value); setGenerated(false); }} onEnd={value => { setEndDate(value); setGenerated(false); }} />
      {view === "scope" && <div className="report-controls report-compact-filters"><label className="report-filter"><span>Employee</span><select value={employee} onChange={event => { setEmployee(event.target.value); setGenerated(false); }}><option>All employees</option>{[...new Set(scopedRecords.map(record => record.employee))].map(name => <option key={name}>{name}</option>)}</select></label></div>}
      <div className="report-generation-actions"><button className="button button-secondary" onClick={resetFilters}>Reset</button><button className="button button-primary" onClick={generateReport}>Generate attendance report</button></div>
      {generated && <><div className="report-export-actions"><span>{reportTitle} · {describeDateRange(startDate, endDate)}</span><button className="button button-primary" onClick={exportReport} disabled={!rows.length}>Export report</button></div>{exportNotice && <p className="report-export-notice" role="status">{exportNotice}</p>}{rows.length ? <section className="report-panel"><ReportTable dataset={dataset} rows={rows} /></section> : <div className="report-empty"><h3>No attendance records for this period</h3><p>Choose a different date range and generate the report again.</p></div>}</>}
    </main>}
  </section>;
}

function ReportFilters({ startDate, endDate, onStart, onEnd }: { startDate: string; endDate: string; onStart: (value: string) => void; onEnd: (value: string) => void }) {
  return <div className="report-controls report-date-controls" aria-label="Report period"><label className="report-filter"><span>From</span><input type="date" value={startDate} onChange={event => onStart(event.target.value)} /></label><label className="report-filter"><span>To</span><input type="date" value={endDate} onChange={event => onEnd(event.target.value)} /></label></div>;
}
function ReportTable({ dataset, rows }: { dataset: Dataset; rows: ReportRow[] }) {
  return <div className="report-table-wrap" tabIndex={0} aria-label={dataset.title + " table"}>
    <table>
      <thead><tr>{dataset.columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
      <tbody>{rows.map((row, rowIndex) => <tr key={row.dateValue + "-" + rowIndex}>{row.values.map((value, cellIndex) => <td key={dataset.columns[cellIndex]}>{dataset.columns[cellIndex] === "Status" ? <span className={"report-status report-status-" + value.toLowerCase().replaceAll(" ", "-")}>{value}</span> : value}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}
