"use client";

import { useEffect, useRef } from "react";

/** Asks before deleting. The native dialog traps focus and closes on Escape. */
export function ConfirmDelete(props: { what: "post" | "reply"; onConfirm: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={props.onClose}
      onClick={(event) => event.target === event.currentTarget && props.onClose()}
      aria-labelledby="confirm-title"
      className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-text backdrop:bg-black/60"
    >
      <div className="p-5">
        <h2 id="confirm-title" className="text-lg font-bold">Delete this {props.what}?</h2>
        <p className="mt-1 text-sm text-muted">You can’t undo this.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="button-quiet" onClick={props.onClose}>Cancel</button>
          <button type="button" className="button !bg-danger !text-bg" onClick={() => { props.onClose(); props.onConfirm(); }}>
            Delete {props.what}
          </button>
        </div>
      </div>
    </dialog>
  );
}
