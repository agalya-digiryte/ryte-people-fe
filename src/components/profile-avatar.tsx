import { useEffect, useState } from "react";
import { userApi } from "@/lib/user-api";

export function notifyProfilePhotoChanged(userId: string) {
  window.dispatchEvent(new CustomEvent("profile-photo-changed", { detail: userId }));
}

export function useProfilePhoto(userId?: string) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    let generation = 0;
    setUrl("");
    if (!userId) return;
    const load = async () => {
      const current = ++generation;
      try {
        const result = await userApi<{ url: string }>(`/user/${encodeURIComponent(userId)}/photo`);
        if (active && current === generation) setUrl(result.url);
      } catch {
        if (active && current === generation) setUrl("");
      }
    };
    const refresh = (event: Event) => { if ((event as CustomEvent<string>).detail === userId) void load(); };
    void load();
    const timer = window.setInterval(load, 4 * 60 * 1000);
    window.addEventListener("profile-photo-changed", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("profile-photo-changed", refresh); };
  }, [userId]);
  return { url, clear: () => setUrl("") };
}

export function ProfileAvatar({ userId, name, className }: { userId?: string; name: string; className: string }) {
  const { url, clear } = useProfilePhoto(userId);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "?";
  return <span className={className} aria-hidden="true">{url ? <img src={url} alt="" onError={clear} /> : initials}</span>;
}
