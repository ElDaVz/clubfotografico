"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./events.module.css";

export function EventDialog({
  id,
  title,
  triggerLabel,
  triggerIcon,
  busy = false,
  wide = false,
  destructive = false,
  openFromHash = false,
  children,
  open = false,
  onDismiss,
  triggerClassName,
  hideTrigger = false,
  iconOnly = false,
  compact = false,
  resetOnClose = false,
}: {
  resetOnClose?: boolean;
  iconOnly?: boolean;
  compact?: boolean;
  open?: boolean;
  onDismiss?: () => void;
  triggerClassName?: string;
  hideTrigger?: boolean;
  id: string;
  title: string;
  triggerLabel: string;
  triggerIcon?: React.ReactNode;
  busy?: boolean;
  wide?: boolean;
  destructive?: boolean;
  openFromHash?: boolean;
  children: React.ReactNode | (() => React.ReactNode);
}) {
  const [opened, setOpened] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const previousOverflow = useRef<string | null>(null);
  const restoreScroll = useCallback(() => {
    if (previousOverflow.current !== null) {
      document.body.style.overflow = previousOverflow.current;
      previousOverflow.current = null;
    }
  }, []);
  const show = useCallback(() => {
    if (!dialog.current) return;
    setOpened(true);
    if (!dialog.current.open) dialog.current.showModal();
    if (previousOverflow.current === null) {
      previousOverflow.current = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
  }, []);
  useEffect(() => {
    if (open) show();
  }, [open, show]);
  useEffect(() => {
    function hashChanged() {
      if (openFromHash && window.location.hash === `#${id}`) show();
    }
    hashChanged();
    window.addEventListener("hashchange", hashChanged);
    return () => {
      window.removeEventListener("hashchange", hashChanged);
      restoreScroll();
    };
  }, [id, openFromHash, restoreScroll, show]);
  useEffect(() => {
    if (busy && dialog.current?.open) dialog.current.focus();
  }, [busy]);
  function finishClose() {
    if (dialog.current?.open) return;
    const wasOpen = previousOverflow.current !== null;
    restoreScroll();
    if (resetOnClose) setOpened(false);
    if (wasOpen) onDismiss?.();
    if (openFromHash && window.location.hash === `#${id}`)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    trigger.current?.focus({ preventScroll: true });
  }
  function close() {
    if (busy) return;
    dialog.current?.close();
    finishClose();
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        hidden={hideTrigger}
        className={
          triggerClassName ?? (destructive ? styles.danger : undefined)
        }
        onClick={show}
        disabled={busy}
        aria-label={iconOnly ? triggerLabel : undefined}
        title={iconOnly ? triggerLabel : undefined}
        aria-haspopup="dialog"
        aria-controls={id}
      >
        {triggerIcon && <>{triggerIcon} </>}
        {!iconOnly && triggerLabel}
      </button>
      <dialog
        ref={dialog}
        id={id}
        className={`${styles.dialog} ${compact ? styles.compact : ""} ${wide ? styles.wide : ""}`}
        aria-labelledby={`${id}-title`}
        aria-busy={busy}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const controls = [
            ...event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
            ),
          ].filter(
            (element) =>
              element.tabIndex >= 0 && element.getClientRects().length > 0,
          );
          const first = controls[0];
          const last = controls.at(-1);
          if (!first) {
            event.preventDefault();
            event.currentTarget.focus();
            return;
          }
          if (
            event.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === event.currentTarget)
          ) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={finishClose}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            close();
        }}
      >
        <header className={styles.dialogHeader}>
          <h2 id={`${id}-title`}>{title}</h2>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={close}
            aria-label={`Cerrar ${title.toLocaleLowerCase("es")}`}
          >
            Cerrar <span aria-hidden="true">×</span>
          </button>
        </header>
        <div className={styles.dialogBody}>
          {typeof children === "function"
            ? opened
              ? children()
              : null
            : children}
        </div>
      </dialog>
    </>
  );
}
