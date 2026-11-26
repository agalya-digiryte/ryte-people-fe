
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function Modal({ id, labelledBy, className = "", onClose, children }: { id?: string; labelledBy: string; className?: string; onClose: () => void; children: ReactNode }) {
  const [main, setMain] = useState<HTMLElement | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => { setMain(document.getElementById("main-content")); }, []);

  useEffect(() => {
    if (!main) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousScroll = window.scrollY;
    const background = Array.from(main.children).filter(element => !element.classList.contains("app-task-page"));
    const navigation = document.querySelector<HTMLElement>(".sidebar");
    const topbar = document.querySelector<HTMLElement>(".topbar");
    const workspace = document.querySelector<HTMLElement>(".workspace");
    background.forEach(element => { (element as HTMLElement).inert = true; });
    if (navigation) navigation.inert = true;
    if (topbar) topbar.inert = true;
    workspace?.setAttribute("data-task-page-open", "");
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", closeOnEscape);
    window.scrollTo(0, 0);
    backRef.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      background.forEach(element => { (element as HTMLElement).inert = false; });
      if (navigation) navigation.inert = false;
      if (topbar) topbar.inert = false;
      workspace?.removeAttribute("data-task-page-open");
      previousFocus?.focus({ preventScroll: true });
      window.scrollTo(0, previousScroll);
    };
  }, [main]);

  if (!main) return null;
  return createPortal(<section id={id} className={`app-task-page ${className}`} aria-labelledby={labelledBy}>
    <div className="app-task-page-inner">
      <button ref={backRef} type="button" className="app-task-back" onClick={onClose}>← Back</button>
      {children}
    </div>
  </section>, main);
}
