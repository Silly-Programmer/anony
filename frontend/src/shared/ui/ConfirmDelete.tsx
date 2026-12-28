"use client";

import { ConfirmDialog } from "./ConfirmDialog";

/** Asks before deleting. Native dialog traps focus and closes on Escape. */
export function ConfirmDelete(props: { what: "post" | "reply"; onConfirm: () => void; onClose: () => void }) {
  return (
    <ConfirmDialog
      title={`Delete this ${props.what}?`}
      message="You can’t undo this."
      confirmLabel={`Delete ${props.what}`}
      cancelLabel="Cancel"
      danger
      onConfirm={props.onConfirm}
      onClose={props.onClose}
    />
  );
}
