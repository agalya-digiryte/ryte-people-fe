"use client";

import "aws-amplify/auth/enable-oauth-listener";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchAuthSession, signOut } from "aws-amplify/auth";
import "@/features/auth/config";
import { AppShell } from "@/components/app-shell";
import { clearUserApiCache } from "@/lib/user-api";
import type { PreviewRole } from "@/features/dashboard/dashboard";

const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://v1hm5wpr64.execute-api.ap-south-1.amazonaws.com/dev";
const roles: Record<string, PreviewRole> = { Employee: "employee", Admin: "admin", "Super Admin": "super-admin" };

export default function HomePage() {
  const [account, setAccount] = useState<{ role: PreviewRole; name: string; designation: string; id: string } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const router = useRouter();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const kind = params.get("request_type"), requestId = params.get("request_id"), userId = params.get("request_user_id");
    if ((kind === "leave" || kind === "comp-off") && requestId && userId && requestId.length <= 128 && userId.length <= 128) {
      sessionStorage.setItem("ryte-email-request", new URLSearchParams({ request_type: kind, request_id: requestId, request_user_id: userId }).toString());
    }
    let active = true;
    const controller = new AbortController();
    setError("");
    async function loadAccount() {
      let token: string | undefined;
      try {
        token = (await fetchAuthSession()).tokens?.idToken?.toString();
      } catch {
        if (active) router.replace("/login");
        return;
      }
      if (!token) {
        if (active) router.replace("/login");
        return;
      }
      try {
        const response = await fetch(`${apiUrl.replace(/\/$/, "")}/user/get-user`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (response.status === 401) {
          if (active) router.replace("/login");
          return;
        }
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          const detail = typeof body?.detail === "string" ? body.detail : `Account access request failed (HTTP ${response.status}).`;
          throw new Error(detail);
        }
        const user = await response.json();
        const role = typeof user.account_access === "string" && Object.hasOwn(roles, user.account_access) ? roles[user.account_access] : undefined;
        if (!role) throw new Error("Unknown account access");
        if (active) setAccount({ role, name: typeof user.email === "string" && user.email ? user.email : "My account", designation: typeof user.designation === "string" ? user.designation : "Employee", id: typeof user.id === "string" ? user.id : "" });
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "We couldn't load your account access. Please try again or contact an administrator.");
      }
    }
    void loadAccount();
    return () => { active = false; controller.abort(); };
  }, [router, attempt]);
  if (account) return <AppShell role={account.role} accountName={account.name} designation={account.designation} accountUserId={account.id} />;
  return <main className="login-page" aria-live="polite">{error ? <div><p>{error}</p><button className="button button-primary" onClick={() => setAttempt(value => value + 1)}>Try again</button><button className="button button-secondary" onClick={async () => { await signOut(); clearUserApiCache(); router.replace("/login"); }}>Sign out</button></div> : "Checking your session…"}</main>;
}
