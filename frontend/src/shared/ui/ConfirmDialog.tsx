"use client";

import { useEffect, useRef } from "react";

/**
 * A themed confirmation box. Replaces window.confirm() with a dialog that
 * matches the site theme (light/dark) and traps focus natively.
 */
export function ConfirmDialog(props: {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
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
          {props.title ?? "Are you sure?"}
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
