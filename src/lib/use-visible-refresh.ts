import { useEffect, useRef, useState } from "react";

// ponytail: polling provides bounded freshness; use server push for immediate updates.
export function useVisibleRefresh(enabled: boolean, paths = "") {
  const [revision, setRevision] = useState(0);
  const lastRefresh = useRef(Date.now());
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (document.hidden || Date.now() - lastRefresh.current < 60_000) return;
      lastRefresh.current = Date.now();
      setRevision(value => value + 1);
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    const onChange = (event: Event) => {
      const path = (event as CustomEvent<string>).detail;
      if (paths && paths.split(",").some(prefix => path === prefix || path.startsWith(`${prefix}/`))) {
        lastRefresh.current = Date.now();
        setRevision(value => value + 1);
      }
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("ryte:data-changed", onChange);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("ryte:data-changed", onChange); };
  }, [enabled, paths]);
  return revision;
}
