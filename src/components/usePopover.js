import { useEffect, useRef } from "react";

/* Shared behaviour for the header popovers: Escape and outside click close it,
   focus moves into the panel when it opens and returns to the trigger when it closes. */
export function usePopover(open, onClose) {
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return undefined;
    let closedByOutsideClick = false;
    const panel = panelRef.current;
    if (panel) {
      const first = panel.querySelector('textarea, input:not([tabindex="-1"]), select, button, [href]');
      (first || panel).focus();
    }
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); onCloseRef.current(); } };
    const onDown = (e) => {
      const inside = (panelRef.current && panelRef.current.contains(e.target)) || (triggerRef.current && triggerRef.current.contains(e.target));
      if (!inside) { closedByOutsideClick = true; onCloseRef.current(); }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      // give focus back to the trigger unless the user clicked somewhere else on purpose
      if (!closedByOutsideClick && triggerRef.current && document.contains(triggerRef.current)) triggerRef.current.focus();
    };
  }, [open]);

  return { triggerRef, panelRef };
}
