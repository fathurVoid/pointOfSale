import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog with the same focus-management contract used by StockManager:
 * focus moves into the dialog on open, Tab is trapped, Escape closes it when
 * closing is allowed, background content is made inert, and focus returns to
 * the element that opened the dialog when it unmounts.
 */
export default function AccessibleDialog({
  as: DialogElement = "div",
  labelledBy,
  describedBy,
  onClose,
  closeDisabled = false,
  className = "",
  children,
  ...rest
}) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeDisabledRef.current = closeDisabled;
  }, [closeDisabled]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement;
    const backgroundState = new Map();

    for (const child of Array.from(document.body.children)) {
      if (child === dialog || child.contains(dialog)) {
        continue;
      }

      backgroundState.set(child, {
        hadInert: child.hasAttribute("inert"),
        ariaHidden: child.getAttribute("aria-hidden"),
      });
      child.setAttribute("inert", "");
      child.setAttribute("aria-hidden", "true");
    }

    function getFocusable() {
      return Array.from(dialog?.querySelectorAll(FOCUSABLE_SELECTOR) ?? []);
    }

    const initialFocus = getFocusable()[0];
    (initialFocus ?? dialog)?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        if (!closeDisabledRef.current) {
          event.preventDefault();
          onCloseRef.current?.();
        }
        return;
      }

      if (event.key !== "Tab" || !dialog) {
        return;
      }

      const focusable = getFocusable();

      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (!dialog.contains(active)) {
        event.preventDefault();
        first.focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);

      for (const [child, state] of backgroundState) {
        if (!state.hadInert) {
          child.removeAttribute("inert");
        }

        if (state.ariaHidden === null) {
          child.removeAttribute("aria-hidden");
        } else {
          child.setAttribute("aria-hidden", state.ariaHidden);
        }
      }

      if (
        previouslyFocused instanceof HTMLElement &&
        document.contains(previouslyFocused)
      ) {
        previouslyFocused.focus();
      }
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) {
          onClose?.();
        }
      }}
    >
      <DialogElement
        {...rest}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`${className} outline-none`}
      >
        {children}
      </DialogElement>
    </div>,
    document.body,
  );
}
