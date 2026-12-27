"use client";

import { useState, type FormEvent } from "react";
import { CircleHelp, Plus, X } from "lucide-react";
import { sections, type SectionId } from "@/lib/ats-data";

type CreateDialogProps = {
  section: SectionId;
  onClose: () => void;
  onSave: (name: string, detail: string, email?: string) => Promise<void>;
  error: string;
  demoMode: boolean;
};

export function CreateDialog({ section, onClose, onSave, error, demoMode }: CreateDialogProps) {
  const isRequirement = section === "Requirements";
  const isCandidate = section === "Candidates";
  const actionLabel = sections.find((item) => item.id === section)?.action ?? "Create record";
  const firstLabel = isRequirement ? "Job title" : isCandidate ? "Candidate name" : section === "Clients & Vendors" ? "Account name" : section === "My Work" ? "Task title" : "Record name";
  const [name, setName] = useState("");
  const [detail, setDetail] = useState("");
  const [email, setEmail] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onSave(name.trim(), detail.trim(), email.trim());
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-heading">
      <div className="modal-heading"><div><span className="modal-icon"><Plus size={18} /></span><div><h2 id="create-heading">{section === "Dashboard" ? "Quick create" : actionLabel}</h2><p>Add a record to {section === "Dashboard" ? "your workspace" : section.toLowerCase()}.</p></div></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button></div>
      <form onSubmit={submit}>
        <label className="form-field"><span>{firstLabel} <b>*</b></span><input autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder={isRequirement ? "e.g. Senior Software Engineer" : isCandidate ? "e.g. Alex Morgan" : "Enter a name"} /></label>
        <label className="form-field"><span>{isRequirement ? "Client and location" : isCandidate ? "Skills and location" : "Details"}</span><input value={detail} onChange={(event) => setDetail(event.target.value)} placeholder={isRequirement ? "Client · City, State · Work mode" : "Add a short description"} /></label>
        {isCandidate && <label className="form-field"><span>Email address <b>*</b></span><input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></label>}
        <div className="modal-note"><CircleHelp size={15} /><span>{demoMode ? "Demo preview records exist only in this browser session and are not saved." : "Records are saved to the workspace database and visible to signed-in team members."}</span></div>
        {error && <p className="auth-form-error" role="alert">{error}</p>}
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Plus size={16} />Create record</button></div>
      </form>
    </section>
  </div>;
}
