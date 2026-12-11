import { useEffect, useState } from "react";
import { userApi } from "@/lib/user-api";

type Invitation = { user_id: string; legal_name?: string; email?: string; invitation_status?: string; employment_status?: string };

export function PendingInvitations({ onBack }: { onBack: () => void }) {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [sending, setSending] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  async function resend(user: Invitation) {
    if (sending.includes(user.user_id)) return;
    setSending(current => [...current, user.user_id]);
    setLoadError(""); setMessage("");
    try {
      await userApi(`/user/${encodeURIComponent(user.user_id)}/retry-invitation`, { method: "POST" });
      setInvitations(current => current.map(item => item.user_id === user.user_id ? { ...item, invitation_status: "Sent" } : item));
      setMessage(`Invitation sent to ${user.email}.`);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "Unable to resend invitation."); }
    finally { setSending(current => current.filter(id => id !== user.user_id)); }
  }
  useEffect(() => {
    let active = true;
    async function load() {
      let cursor: string | null = null;
      const users: Invitation[] = [];
      do {
        const page: { users: Invitation[]; next_cursor: string | null } = await userApi(`/user/pending-invitations${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
        users.push(...page.users); cursor = page.next_cursor;
      } while (cursor);
      if (active) setInvitations(users.filter(user =>
        user.invitation_status === "Sent" && user.employment_status === "Invited" ||
        ["Sending", "Failed", "Setup pending"].includes(user.invitation_status ?? "") && ["Inactive", "Invited"].includes(user.employment_status ?? "")
      ));
    }
    load().catch(cause => { if (active) setLoadError(cause instanceof Error ? cause.message : "Unable to load invitations."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return <section className="people-pending" aria-label="Pending invitations">
    
    <h2>Pending invitations</h2>
    {loadError && <p className="form-error" role="alert">{loadError}</p>}
    {message && <p role="status">{message}</p>}
    
    {loading ? <p>Loading invitations…</p> : invitations.length ?
      <ul>{invitations.map(user => <li key={user.user_id}><strong>{user.legal_name || user.email}</strong><span>{user.email}</span><span>{user.invitation_status === "Setup pending" ? "Account setup pending · Check the employee's Google sign-in" : user.invitation_status === "Sending" ? "Invitation is being processed" : user.invitation_status === "Failed" ? "Invitation failed" : "Invitation sent · Awaiting first sign-in"}</span>{["Sent", "Failed", "Sending"].includes(user.invitation_status ?? "") && <button type="button" disabled={sending.includes(user.user_id)} onClick={() => void resend(user)}>{sending.includes(user.user_id) ? "Sending…" : "Resend invitation"}</button>}</li>)}</ul> :
      <p>No invitations are awaiting sign-in.</p>}
  </section>;
}
