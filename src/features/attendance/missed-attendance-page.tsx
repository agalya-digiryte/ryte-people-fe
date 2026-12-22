import { useState } from "react";
import { halfDayLeaveLabel, type AttendanceRecord } from "./attendance-api";

export function MissedAttendancePage({ records, onResolve }: { records: AttendanceRecord[]; onResolve: (choice: "leave" | "correction", date?: string) => void }) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  if (!records.length) return <section className="dashboard-section"><h1>Resolve missed attendance</h1><p>No missed working days to resolve.</p></section>;
  return <section className="dashboard-section" aria-labelledby="missed-attendance-heading">
    <div className="dashboard-section-head"><h1 id="missed-attendance-heading">Resolve missed attendance</h1><span>{records.length} {records.length === 1 ? "day" : "days"}</span></div>
    <ul className="missed-attendance-list">{records.map(record => <li key={record.work_date}>
      <div className="missed-attendance-row"><div><strong>{new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(record.work_date + "T12:00:00Z"))}</strong><p>{record.half_day_leave ? `${halfDayLeaveLabel(record)} · Resolve the remaining working half` : "No check-in recorded"}</p></div>
      <button type="button" className="button button-secondary" aria-expanded={selectedDate === record.work_date} onClick={() => setSelectedDate(selectedDate === record.work_date ? null : record.work_date)}>Resolve</button></div>
      {selectedDate === record.work_date && <div className="missed-attendance-actions"><button type="button" className="button button-secondary" onClick={() => onResolve("leave", record.work_date)}>Apply leave</button><button type="button" className="button button-secondary" onClick={() => onResolve("correction", record.work_date)}>Request correction</button></div>}
    </li>)}</ul>
  </section>;
}

