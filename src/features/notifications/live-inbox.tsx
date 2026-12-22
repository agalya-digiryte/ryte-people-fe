import { notificationCopy, type NotificationCopyInput } from "./notification-copy";
import { useCallback, useEffect, useRef, useState } from "react";
import { userApi } from "@/lib/user-api";
import { Icon } from "@/components/icon";


export type NotificationTarget = { request_type: "leave" | "comp-off" | "attendance"; request_user_id: string; request_id: string; needs_action: boolean; work_date?: string; notification_id?: string; notification_read?: boolean; token: number };
type Item = Omit<NotificationTarget, "token"> & NotificationCopyInput & { id: string; title: string; requester_name?: string; message: string; created_at: string; read_at?: string; needs_action: boolean };
type Page = { notifications: Item[]; unread_count: number; next_cursor: string | null };
// One poller for the shell: count outside the inbox, full pages only inside it.
export function useInbox(open = false, paused = false) {
  const [page, setPage] = useState<Page>({ notifications: [], unread_count: 0, next_cursor: null });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mode = useRef({ open, paused });
  mode.current = { open, paused };
  const state = useRef({ pending: null as Promise<void> | null, pendingFull: false, countAt: 0, fullAt: 0,
    revision: 0, more: false, paginated: false, reads: new Map<string, Promise<void>>() });
  const latest = useRef(page);
  latest.current = page;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const refresh = useCallback(async (force = true): Promise<void> => {
    const control = state.current;
    // Timer, visibility and Retry all share the same in-flight request.
    if (control.pending) {
      if (control.pendingFull || !mode.current.open) return control.pending;
      await control.pending;
      return refresh(false);
    }
    if (!mounted.current || mode.current.paused || document.hidden || control.more || control.reads.size) return;
    const full = mode.current.open;
    const loadedAt = full ? control.fullAt : control.countAt;
    if (!force && loadedAt && Date.now() - loadedAt < 15000) return;
    const revision = control.revision;
    const requestedAt = Date.now();
    const request = (async () => {
      try {
        const result = await userApi<Page | { unread_count: number }>(full ? "/notifications" : "/notifications/unread-count");
        if (!mounted.current || revision !== control.revision) return;
        const fullResult = "notifications" in result ? result : null;
        setPage(current => fullResult ? {
          ...fullResult,
          notifications: control.paginated ? [...fullResult.notifications, ...current.notifications.filter(old => !fullResult.notifications.some(item => item.id === old.id))] : fullResult.notifications,
          next_cursor: control.paginated ? current.next_cursor : fullResult.next_cursor,
        } : { ...current, unread_count: result.unread_count });
        control.countAt = requestedAt;
        if (full) control.fullAt = control.countAt;
        setError("");
      } catch (e) {
        if (mounted.current) setError(e instanceof Error ? e.message : "Unable to load notifications.");
      }
    })();
    control.pendingFull = full;
    control.pending = request;
    try { await request; } finally { if (control.pending === request) control.pending = null; }
  }, []);

  useEffect(() => {
    if (paused) return;
    const load = () => { void refresh(false); };
    load();
    const timer = window.setInterval(load, 15000);
    document.addEventListener("visibilitychange", load);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, [open, paused, refresh]);

  async function more() {
    const control = state.current;
    if (!mode.current.open || control.more || !latest.current.next_cursor) return;
    control.more = true; setBusy(true);
    // Let a pending first-page refresh settle before extending its cursor.
    if (control.pending) await control.pending;
    const cursor = latest.current.next_cursor;
    const revision = control.revision;
    try {
      if (!cursor || !mode.current.open) return;
      const result = await userApi<Page>(`/notifications?cursor=${encodeURIComponent(cursor)}`);
      if (!mounted.current || revision !== control.revision) return;
      control.paginated = true;
      setPage(current => ({ ...result, notifications: [...current.notifications, ...result.notifications.filter(item => !current.notifications.some(old => old.id === item.id))] }));
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : "Unable to load notifications."); }
    finally { control.more = false; if (mounted.current) setBusy(false); }
  }
  async function read(id: string) {
    const control = state.current;
    if (control.reads.has(id)) return control.reads.get(id);
    if (latest.current.notifications.some(item => item.id === id && item.read_at)) return;
    control.revision += 1;
    control.countAt = 0; control.fullAt = 0;
    const request = (async () => {
      try {
        await userApi(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
        if (mounted.current) setPage(current => ({ ...current,
          unread_count: Math.max(0, current.unread_count - (current.notifications.some(item => item.id === id && !item.read_at) ? 1 : 0)),
          notifications: current.notifications.map(item => item.id === id ? { ...item, read_at: item.read_at || new Date().toISOString() } : item),
        }));
      } catch (e) {
        if (mounted.current) setError(e instanceof Error ? e.message : "Unable to mark notification as read.");
        throw e;
      }
    })();
    control.reads.set(id, request);
    try { await request; } finally { control.reads.delete(id); }
  }
  return { page, error, busy, refresh, more, read };
}
export function LiveInbox({ inbox, onOpenRequest }: { inbox: ReturnType<typeof useInbox>; onOpenRequest: (target: NotificationTarget) => void }) {
  const [filter, setFilter] = useState("all");
  const [opening, setOpening] = useState(""); const [error, setError] = useState("");
  async function open(item: Item) {
    setOpening(item.id); setError("");
    try {
      onOpenRequest({ ...item, notification_id: item.id, notification_read: Boolean(item.read_at), token: Date.now() });
    }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to open request."); }
    finally { setOpening(""); }
  }
  const items = inbox.page.notifications.filter(item => filter === "all" || (filter === "unread" ? !item.read_at : item.needs_action));
  return <section className="notifications-page"><h1 className="sr-only">Notifications</h1><div className="notifications-filters">{["all", "unread", "action"].map(value => <button key={value} className={filter === value ? "selected" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === "action" ? "Needs action" : value === "unread" ? "Unread" : "All"}</button>)}</div>{(inbox.error || error) && <p role="alert">{error || inbox.error} <button onClick={() => void inbox.refresh().catch(() => {})}>Retry</button></p>}<div className="notification-list" role="list" aria-label="Notifications">{items.map(item => { const copy = notificationCopy(item); return <article role="listitem" key={item.id} className={`notification-item notification-item-openable${item.read_at ? "" : " is-unread"}`}><span className={`notification-icon${!item.needs_action ? copy.outcome === "approved" ? " notification-outcome-approved" : copy.outcome === "rejected" ? " notification-outcome-rejected" : "" : ""}`} aria-hidden="true"><Icon name={!item.needs_action && copy.outcome === "approved" ? "check" : !item.needs_action && copy.outcome === "rejected" ? "close" : item.request_type === "attendance" ? "clock" : "calendar"} /></span><div className="notification-copy"><p>{copy.message}</p><div className="notification-meta"><time dateTime={item.created_at}>{copy.relative}</time>{copy.status && <span>· {copy.status}</span>}{!item.read_at && <span className="notification-unread-label">Unread</span>}</div></div><div className="notification-item-actions"><button type="button" className="notification-action" aria-label={`${item.needs_action ? "View request" : "View details"}: ${copy.message}`} disabled={opening === item.id} onClick={() => void open(item)}>{opening === item.id ? "Opening…" : (item.needs_action ? "View request" : "View details")} <Icon name="arrow" /></button></div></article>; })}</div>{!items.length && !inbox.error && <p>No notifications in this view.</p>}{inbox.page.next_cursor && <button disabled={inbox.busy} onClick={() => void inbox.more()}>Load more</button>}</section>;
}
