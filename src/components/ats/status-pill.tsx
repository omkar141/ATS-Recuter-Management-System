export function StatusPill({ status }: { status: string }) {
  const lowered = status.toLowerCase();
  const tone = lowered.includes("overdue") || lowered.includes("rejected") || lowered.includes("denied")
    ? "danger"
    : lowered.includes("active") || lowered.includes("available") || lowered.includes("filled") || lowered.includes("approved") || lowered.includes("sent")
      ? "success"
      : lowered.includes("hold") || lowered.includes("pending") || lowered.includes("today") || lowered.includes("review")
        ? "warning"
        : "neutral";

  return <span className={`status-pill status-${tone}`}><span className="status-dot" />{status}</span>;
}
