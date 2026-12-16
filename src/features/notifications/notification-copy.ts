export type NotificationCopyInput = { request_type: "leave" | "comp-off" | "attendance"; requester_name?: string; event_type?: string; needs_action: boolean; created_at: string; request_summary?: { day_parts?: Record<string, string>; leave_type?: string; start_date?: string; end_date?: string; days?: number; planned_date?: string; actual_date?: string; work_date?: string; status?: string } };
function date(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}
export function notificationCopy(item: NotificationCopyInput, now = Date.now()) {
  const summary = item.request_summary || {};
  const start = date(summary.start_date), end = date(summary.end_date);
  const requestedDates = Object.keys(summary.day_parts || {}).filter(day => summary.day_parts?.[day] !== "skip").sort();
  const ranges: { start: string; end: string }[] = [];
  for (const day of requestedDates) {
    const last = ranges.at(-1);
    if (last && Date.parse(`${day}T00:00:00Z`) - Date.parse(`${last.end}T00:00:00Z`) === 86400000) last.end = day;
    else ranges.push({ start: day, end: day });
  }
  const range = requestedDates.length ? ranges.map(part => part.start === part.end ? date(part.start) : `${date(part.start)} – ${date(part.end)}`).join(", ") : start && end && start !== end ? `${start} – ${end}` : start || end;
  const workDate = date(summary.actual_date || summary.planned_date || summary.work_date);
  const label = item.request_type === "leave" ? "Leave" : item.request_type === "comp-off" ? "Comp-off" : "Attendance correction";
  const type = summary.leave_type || "leave";
  const event = item.event_type || "updated";
  const outcome = ({ approved: "approved", rejected: "rejected", cancelled: "cancelled", "pre-approved": "pre-approved", pre_approved: "pre-approved", awaiting_approval: "awaiting approval", pending_validation: "awaiting validation" } as Record<string, string>)[event] || "updated";
  const person = item.requester_name || "An employee";
  let title: string, message: string;
  if (item.needs_action) {
    title = item.request_type === "leave" ? "New leave request" : `${label} request`;
    message = item.request_type === "leave" ? `${person} requested ${summary.days != null ? `${summary.days} ${Number(summary.days) === 1 ? "day" : "days"} of ` : ""}${type}${range ? ` (${range})` : ""}.` : `${person} requested ${item.request_type === "attendance" ? "attendance correction" : "comp-off"}${workDate ? ` for ${workDate}` : ""}.`;
  } else {
    title = `${label} ${outcome}`;
    message = item.request_type === "leave" ? `Your ${type}${range ? ` for ${range}` : ""} is ${outcome}.` : `Your ${item.request_type === "attendance" ? "attendance correction" : "comp-off request"}${workDate ? ` for ${workDate}` : ""} is ${outcome}.`;
  }
  const elapsed = Math.max(0, now - Date.parse(item.created_at));
  const minutes = Math.floor(elapsed / 60000), hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
  const relative = !Number.isFinite(elapsed) ? "" : minutes < 1 ? "Just now" : hours < 1 ? `${minutes} min ago` : days < 1 ? `${hours} ${hours === 1 ? "hour" : "hours"} ago` : `${days} ${days === 1 ? "day" : "days"} ago`;
  return { title, message, relative, status: item.needs_action ? (summary.status === "Pending validation" ? "Pending validation" : "Pending approval") : "", outcome, label };
}
