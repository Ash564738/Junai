"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel = "Xóa",
  onConfirm,
  className = "text-danger",
}: {
  children: ReactNode;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) setOpen(false);
      if (event.key !== "Tab") return;
      if (event.shiftKey && document.activeElement === cancelRef.current) {
        event.preventDefault();
        confirmRef.current?.focus();
      } else if (!event.shiftKey && document.activeElement === confirmRef.current) {
        event.preventDefault();
        cancelRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, pending]);

  useEffect(() => {
    if (open) {
      wasOpen.current = true;
    } else if (wasOpen.current) {
      wasOpen.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  async function confirm() {
    setPending(true);
    setError("");
    try {
      await onConfirm();
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thực hiện được. Hãy thử lại.");
    } finally {
      setPending(false);
    }
  }

  return <>
    <button ref={triggerRef} type="button" onClick={() => { setError(""); setOpen(true); }} className={className}>{children}</button>
    {open && <div className="fixed inset-0 z-[100] grid place-items-center bg-black/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setOpen(false); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description" className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl">
        <div className="mb-4 flex size-11 items-center justify-center rounded-2xl bg-danger/10 text-danger"><AlertTriangle aria-hidden="true" className="size-5" /></div>
        <h2 id="confirm-title" className="text-lg font-semibold">{title}</h2>
        <p id="confirm-description" className="mt-2 text-sm leading-6 text-ink-muted">{description}</p>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button ref={cancelRef} type="button" disabled={pending} onClick={() => setOpen(false)} className="button-secondary">Hủy</button>
          <button ref={confirmRef} type="button" disabled={pending} onClick={confirm} className="button-primary !bg-danger">{pending ? "Đang xóa…" : confirmLabel}</button>
        </div>
      </section>
    </div>}
  </>;
}
