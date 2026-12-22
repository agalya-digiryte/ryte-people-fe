import type { NotificationTarget } from "./live-inbox";

export function notificationRequestPath(target: Pick<NotificationTarget, "request_type" | "request_user_id" | "request_id" | "work_date">) {
  const owner = encodeURIComponent(target.request_user_id);
  const id = encodeURIComponent(target.request_id);
  if (target.request_type === "attendance") {
    if (!target.work_date || !/^\d{4}-\d{2}-\d{2}$/.test(target.work_date)) throw new Error("This notification is missing its attendance date.");
    return `/attendance/corrections/${owner}/${target.work_date}/${id}`;
  }
  return `/leave/${target.request_type === "leave" ? "requests" : "comp-off"}/${owner}/${id}`;
}
