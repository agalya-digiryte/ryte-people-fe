"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchAuthSession } from "aws-amplify/auth";
import "@/features/auth/config";
import { AppShell } from "@/components/app-shell";

export default function HomePage() {
  const [authenticated, setAuthenticated] = useState(false);
  const router = useRouter();
  useEffect(() => {
    let active = true;
    fetchAuthSession().then(session => {
      if (!active) return;
      if (session.tokens?.accessToken) setAuthenticated(true);
      else router.replace("/login");
    }, () => { if (active) router.replace("/login"); });
    return () => { active = false; };
  }, [router]);
  return authenticated ? <AppShell /> : <main className="login-page" aria-live="polite">Checking your session…</main>;
}
