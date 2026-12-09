import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Both teaching boards can take over the NewQ window without ending the lesson. */
export function WhiteboardView({ label, className, status, children, expandedContent }: {
  label: string; className: string; status?: string; children: ReactNode; expandedContent?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (expanded && modal) {
      modal.showModal();
      return () => { if (modal.open) modal.close(); };
    }
    if (restoreFocus.current) {
      restoreFocus.current = false;
      toggle.current?.focus({ preventScroll: true });
    }
  }, [expanded]);

  if (expanded) return <dialog ref={dialog} className={className + " study-full-board"} aria-label={label}
    onCancel={(event) => { event.preventDefault(); setExpanded(false); }}>
    <div className="study-board-toolbar"><button type="button" autoFocus onClick={() => setExpanded(false)}>Exit full screen</button></div>
    {status && <p className="notice" role="status">{status}</p>}
    {children}
    {expandedContent}
  </dialog>;

  return <section className={className} aria-label={label}>
    <div className="study-board-toolbar"><button type="button" ref={toggle} onClick={() => {
      restoreFocus.current = true;
      setExpanded(true);
    }}>Full screen</button></div>
    {children}
  </section>;
}
