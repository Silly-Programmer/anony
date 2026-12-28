"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface Pending extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

const ConfirmContext = createContext<((opts: ConfirmOptions) => Promise<boolean>) | null>(null);

/** Promise-based confirmation. Resolves true if the user confirms, false if cancelled. */
export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return ctx;
}

/** Wrap the app (or a subtree) so useConfirm() works anywhere inside. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const ask = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending({ ...opts, resolve });
      }),
    [],
  );

  useEffect(() => {
    if (pending) {
      if (!dialog.current?.open) dialog.current?.showModal();
    } else if (dialog.current?.open) {
      dialog.current?.close();
    }
  }, [pending]);

  const finish = (value: boolean) => {
    const current = pending;
    setPending(null);
    current?.resolve(value);
  };

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <dialog
        ref={dialog}
        onClose={() => finish(false)}
        onClick={(e) => e.target === e.currentTarget && finish(false)}
        aria-labelledby="confirm-title"
        className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-text backdrop:bg-black/60"
      >
        <div className="p-5">
          <h2 id="confirm-title" className="text-lg font-bold">
            {pending?.title ?? (pending?.danger ? "Are you sure?" : "Confirm")}
          </h2>
          <p className="mt-2 text-sm text-muted">{pending?.message}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="button-quiet" onClick={() => finish(false)}>
              {pending?.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="button"
              className={pending?.danger ? "button !bg-danger !text-bg" : "button"}
              onClick={() => finish(true)}
            >
              {pending?.confirmLabel ?? "OK"}
            </button>
          </div>
        </div>
      </dialog>
    </ConfirmContext.Provider>
  );
}

/**
 * Standalone confirmation dialog (no provider needed) — used by ConfirmDelete
 * and anywhere a component wants a one-off modal.
 */
export function ConfirmDialog(props: ConfirmOptions & { onConfirm: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={props.onClose}
      onClick={(e) => e.target === e.currentTarget && props.onClose()}
      aria-labelledby="confirm-title"
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-text backdrop:bg-black/60"
    >
      <div className="p-5">
        <h2 id="confirm-title" className="text-lg font-bold">
          {props.title ?? (props.danger ? "Are you sure?" : "Confirm")}
        </h2>
        <p className="mt-2 text-sm text-muted">{props.message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="button-quiet" onClick={props.onClose}>
            {props.cancelLabel ?? "Cancel"}
          </button>
          <button
            type="button"
            className={props.danger ? "button !bg-danger !text-bg" : "button"}
            onClick={() => {
              props.onClose();
              props.onConfirm();
            }}
          >
            {props.confirmLabel ?? "OK"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
