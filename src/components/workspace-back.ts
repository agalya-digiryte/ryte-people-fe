"use client";

import { useEffect, useRef } from "react";

const actions = new Map<symbol, { run: () => void; priority: number; section?: string }>();

export function useWorkspaceBack(action: () => void, enabled: boolean, section?: string, priority = 0) {
  const latest = useRef(action);
  latest.current = action;
  useEffect(() => {
    if (!enabled) return;
    const id = Symbol();
    actions.set(id, { run: () => latest.current(), priority, section });
    return () => { actions.delete(id); };
  }, [enabled, section, priority]);
}

export function runWorkspaceBack(section: string) {
  const available = [...actions.values()].reverse().filter(item => !item.section || item.section === section);
  const action = available.sort((a, b) => b.priority - a.priority)[0];
  if (!action) return false;
  action.run();
  return true;
}
