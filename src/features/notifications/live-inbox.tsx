import { notificationCopy, type NotificationCopyInput } from "./notification-copy";
import { useCallback, useEffect, useState } from "react";
import { userApi } from "@/lib/user-api";
import { Icon } from "@/components/icon";


export type NotificationTarget = { request_type: "leave" | "comp-off" | "attendance"; request_user_id: string; request_id: string; needs_action: boolean; work_date?: string; token: number };
type Item = Omit<NotificationTarget, "token"> & NotificationCopyInput & { id: string; title: string; requester_name?: string; message: string; created_at: string; read_at?: string; needs_action: boolean };
type Page = { notifications: Item[]; unread_count: number; next_cursor: string | null };
export function useInbox() {
  const [page, setPage] = useState<Page>({ notifications: [], unread_count: 0, next_cursor: null });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const result = await userApi<Page>("/notifications"); setPage(result); setError("");
  }, []);
  useEffect(() => {
    let alive = true; let running = false;
    const load = async () => {
      if (document.hidden || running) return;
      running = true;
      try { const data = await userApi<Page>("/notifications"); if (alive) { setPage(data); setError(""); } }
      catch (e) { if (alive) setError(e instanceof Error ? e.message : "Unable to load notifications."); }
      finally { running = false; }
    };
    void load(); const timer = window.setInterval(load, 15000);
    document.addEventListener("visibilitychange", load);
    return () => { alive = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, []);
  async function more() {
    if (!page.next_cursor || busy) return; setBusy(true);
    try { const result = await userApi<Page>(`/notifications?cursor=${encodeURIComponent(page.next_cursor)}`); setPage(current => ({ ...result, notifications: [...current.notifications, ...result.notifications.filter(item => !current.notifications.some(old => old.id === item.id))] })); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load notifications."); }
    finally { setBusy(false); }
  }
  async function read(id: string) {
    try { await userApi(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" }); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to mark notification as read."); throw e; }
    setPage(current => ({ ...current, unread_count: Math.max(0, current.unread_count - (current.notifications.some(item => item.id === id && !item.read_at) ? 1 : 0)), notifications: current.notifications.map(item => item.id === id ? { ...item, read_at: item.read_at || new Date().toISOString() } : item) }));
  }
  return { page, error, busy, refresh, more, read };
}
export function LiveInbox({ inbox, onOpenRequest }: { inbox: ReturnType<typeof useInbox>; onOpenRequest: (target: NotificationTarget) => void }) {
  const [filter, setFilter] = useState("all");
  const [opening, setOpening] = useState(""); const [error, setError] = useState("");
  async function open(item: Item) {
    setOpening(item.id); setError("");
    try {
      await userApi(`/notifications/${encodeURIComponent(item.id)}/request`);
      onOpenRequest({ ...item, token: Date.now() });
      if (!item.read_at) void inbox.read(item.id).catch(() => {});
    }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to open request."); }
    finally { setOpening(""); }
  }
  const items = inbox.page.notifications.filter(item => filter === "all" || (filter === "unread" ? !item.read_at : item.needs_action));
  return <section className="notifications-page"><h1 className="sr-only">Notifications</h1><div className="notifications-filters">{["all", "unread", "action"].map(value => <button key={value} className={filter === value ? "selected" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === "action" ? "Needs action" : value === "unread" ? "Unread" : "All"}</button>)}</div>{(inbox.error || error) && <p role="alert">{error || inbox.error} <button onClick={() => void inbox.refresh().catch(() => {})}>Retry</button></p>}<div className="notification-list" role="list" aria-label="Notifications">{items.map(item => { const copy = notificationCopy(item); return <article role="listitem" key={item.id} className={`notification-item notification-item-openable${item.read_at ? "" : " is-unread"}`}><span className={`notification-icon${!item.needs_action ? copy.outcome === "approved" ? " notification-outcome-approved" : copy.outcome === "rejected" ? " notification-outcome-rejected" : "" : ""}`} aria-hidden="true"><Icon name={!item.needs_action && copy.outcome === "approved" ? "check" : !item.needs_action && copy.outcome === "rejected" ? "close" : item.request_type === "attendance" ? "clock" : "calendar"} /></span><div className="notification-copy"><p>{copy.message}</p><div className="notification-meta"><time dateTime={item.created_at}>{copy.relative}</time>{copy.status && <span>· {copy.status}</span>}{!item.read_at && <span className="notification-unread-label">Unread</span>}</div></div><div className="notification-item-actions"><button type="button" className="notification-action" aria-label={`${item.needs_action ? "View request" : "View details"}: ${copy.message}`} disabled={opening === item.id} onClick={() => void open(item)}>{opening === item.id ? "Opening…" : (item.needs_action ? "View request" : "View details")} <Icon name="arrow" /></button></div></article>; })}</div>{!items.length && !inbox.error && <p>No notifications in this view.</p>}{inbox.page.next_cursor && <button disabled={inbox.busy} onClick={() => void inbox.more()}>Load more</button>}</section>;
}
