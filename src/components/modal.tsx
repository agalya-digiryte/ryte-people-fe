
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useWorkspaceBack } from "@/components/workspace-back";

export function Modal({ id, labelledBy, className = "", onClose, children }: { id?: string; labelledBy: string; className?: string; onClose: () => void; children: ReactNode }) {
  const [main, setMain] = useState<HTMLElement | null>(null);
  const pageRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useWorkspaceBack(() => closeRef.current(), Boolean(main), undefined, 100);

  useEffect(() => { setMain(document.getElementById("main-content")); }, []);

  useEffect(() => {
    if (!main) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousScroll = window.scrollY;
    const background = Array.from(main.children).filter(element => !element.classList.contains("app-task-page"));
    const navigation = document.querySelector<HTMLElement>(".sidebar");
    const topActions = document.querySelector<HTMLElement>(".topbar .top-actions");
    const workspace = document.querySelector<HTMLElement>(".workspace");
    background.forEach(element => { (element as HTMLElement).inert = true; });
    if (navigation) navigation.inert = true;
    if (topActions) topActions.inert = true;
    workspace?.setAttribute("data-task-page-open", "");
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", closeOnEscape);
    window.scrollTo(0, 0);
    pageRef.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      background.forEach(element => { (element as HTMLElement).inert = false; });
      if (navigation) navigation.inert = false;
      if (topActions) topActions.inert = false;
      workspace?.removeAttribute("data-task-page-open");
      previousFocus?.focus({ preventScroll: true });
      window.scrollTo(0, previousScroll);
    };
  }, [main]);

  if (!main) return null;
  return createPortal(<section ref={pageRef} tabIndex={-1} id={id} className={`app-task-page ${className}`} aria-labelledby={labelledBy}>
    <div className="app-task-page-inner">
      {children}
    </div>
  </section>, main);
}
