"use client";

import { useState } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";

export function DeleteRecordAction({ onDelete, label = "Delete record" }: { onDelete: () => Promise<void>; label?: string }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete() {
    setBusy(true);
    setError("");
    try {
      await onDelete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this record.");
      setBusy(false);
    }
  }

  return <div className="delete-record-action">
    {!confirming ? <button type="button" className="danger-button" onClick={() => { setError(""); setConfirming(true); }}><Trash2 size={14} />{label}</button> : <div className="delete-record-confirm" role="group" aria-label="Confirm record deletion">
      <span>Delete permanently?</span>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
      <button type="button" className="danger-button" disabled={busy} onClick={() => void confirmDelete()}>{busy && <LoaderCircle className="spin" size={14} />}Confirm delete</button>
    </div>}
    {error && <p className="auth-form-error" role="alert">{error}</p>}
  </div>;
}
