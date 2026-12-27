import type { RecordRow, SectionId } from "@/lib/ats-data";

export const ANALYTICS_MODULES = [
  "Requirements",
  "Candidates",
  "Submissions",
  "Interviews & Offers",
  "Placements",
  "Bench",
  "Clients & Vendors",
  "Hotlists",
] as const satisfies readonly SectionId[];

export type AnalyticsModule = (typeof ANALYTICS_MODULES)[number];
export type ReportPeriod = "7d" | "30d" | "quarter" | "all";
export type AnalyticsRecord = RecordRow & { module: AnalyticsModule };
export type AnalyticsData = Partial<Record<SectionId, RecordRow[]>>;

export const REPORT_PERIODS: Array<{ value: ReportPeriod; label: string }> = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "quarter", label: "This quarter" },
  { value: "all", label: "All time" },
];

export function flattenAnalyticsRecords(data: AnalyticsData): AnalyticsRecord[] {
  return ANALYTICS_MODULES.flatMap((module) =>
    (data[module] ?? []).map((record) => ({ ...record, module })),
  );
}

export function parseUpdatedDate(value: string, now = new Date()): Date | null {
  const normalized = value.trim().toLowerCase();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (normalized.startsWith("today")) return today;
  if (normalized.startsWith("yesterday")) return new Date(today.getTime() - 24 * 60 * 60 * 1000);

  const relative = normalized.match(/^(\d+)\s+(minute|hour|day)s?\s+ago$/);
  if (relative) {
    const units = { minute: 60_000, hour: 3_600_000, day: 86_400_000 };
    return new Date(now.getTime() - Number(relative[1]) * units[relative[2] as keyof typeof units]);
  }

  const monthDay = normalized.match(/^([a-z]{3,9})\s+(\d{1,2})$/);
  if (monthDay) {
    const month = new Date(`${monthDay[1]} 1, 2000`).getMonth();
    if (Number.isNaN(month)) return null;
    return new Date(Date.UTC(now.getUTCFullYear(), month, Number(monthDay[2])));
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isWithinReportPeriod(
  value: string,
  period: ReportPeriod,
  now = new Date(),
): boolean {
  if (period === "all") return true;
  const updatedAt = parseUpdatedDate(value, now);
  if (!updatedAt) return false;

  const start = new Date(now);
  if (period === "7d") start.setUTCDate(start.getUTCDate() - 7);
  if (period === "30d") start.setUTCDate(start.getUTCDate() - 30);
  if (period === "quarter") {
    start.setUTCMonth(Math.floor(start.getUTCMonth() / 3) * 3, 1);
    start.setUTCHours(0, 0, 0, 0);
  }

  return updatedAt >= start && updatedAt <= now;
}

export function isInterviewRecord(record: AnalyticsRecord): boolean {
  return record.module === "Interviews & Offers" && record.name.toLowerCase().startsWith("interview");
}

export function isOfferRecord(record: AnalyticsRecord): boolean {
  return record.module === "Interviews & Offers" && record.name.toLowerCase().startsWith("offer");
}

export function formatUpdatedDate(value: string): string {
  const parsed = parseUpdatedDate(value);
  if (!parsed) return value || "Unknown";
  return `${new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(parsed)} UTC`;
}
