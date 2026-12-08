import { useEffect, useState } from "react";
import { userApi } from "@/lib/user-api";

type Invitation = { user_id: string; legal_name?: string; email?: string; invitation_status?: string; employment_status?: string };

export function PendingInvitations({ onBack }: { onBack: () => void }) {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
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
    
    {loading ? <p>Loading invitations…</p> : loadError ? null : invitations.length ?
      <ul>{invitations.map(user => <li key={user.user_id}><strong>{user.legal_name || user.email}</strong><span>{user.email}</span><span>{user.invitation_status === "Setup pending" ? "Account setup pending · Check the employee's Google sign-in" : user.invitation_status === "Sending" ? "Invitation is being processed" : user.invitation_status === "Failed" ? "Invitation failed · Contact an administrator" : "Invitation sent · Awaiting first sign-in"}</span></li>)}</ul> :
      <p>No invitations are awaiting sign-in.</p>}
  </section>;
}
