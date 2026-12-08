"use client";

import { useEffect, useRef, useState } from "react";

const eventName = "ryte:toast";
export function showToast(message: string) {
  if (message && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(eventName, { detail: message }));
}

export function ToastNotifications() {
  const [items, setItems] = useState<{ id: number; message: string }[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    function receive(event: Event) {
      const message = (event as CustomEvent<string>).detail;
      if (!message) return;
      const id = ++nextId.current;
      setItems(current => [...current, { id, message }]);
      const timer = setTimeout(() => { setItems(current => current.filter(item => item.id !== id)); timers.current.delete(timer); }, 5000);
      timers.current.add(timer);
    }
    window.addEventListener(eventName, receive);
    const activeTimers = timers.current;
    return () => { window.removeEventListener(eventName, receive); activeTimers.forEach(clearTimeout); };
  }, []);
  return <div className="toast-stack" aria-live="polite" aria-atomic="false">{items.map(item => <div className="app-toast" key={item.id} role="status"><span>{item.message}</span><button type="button" aria-label="Dismiss notification" onClick={() => setItems(current => current.filter(value => value.id !== item.id))}>×</button></div>)}</div>;
}
