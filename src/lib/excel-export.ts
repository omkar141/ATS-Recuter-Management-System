import writeXlsxFile from "write-excel-file/browser";
import type { RecordRow } from "@/lib/ats-data";

export async function exportRecordsToExcel(moduleName: string, columns: string[], rows: RecordRow[]): Promise<void> {
  const safeFile = moduleName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "records";
  const dateStamp = new Date().toISOString().slice(0, 10);

  const header = [
    { value: "ID", fontWeight: "bold" as const },
    { value: columns[0] ?? "Name", fontWeight: "bold" as const },
    { value: columns[1] ?? "Details", fontWeight: "bold" as const },
    { value: "Email", fontWeight: "bold" as const },
    { value: columns[2] ?? "Status", fontWeight: "bold" as const },
    { value: columns[3] ?? "Owner", fontWeight: "bold" as const },
    { value: "Updated", fontWeight: "bold" as const },
  ];

  const dataRows = rows.map((row) => [
    { value: row.id },
    { value: row.name },
    { value: row.detail ?? "" },
    { value: row.email ?? "" },
    { value: row.status },
    { value: row.owner },
    { value: row.updated ?? "" },
  ]);

  await writeXlsxFile(
    [header, ...dataRows],
    {
      columns: [
        { width: 38 },
        { width: 28 },
        { width: 42 },
        { width: 28 },
        { width: 18 },
        { width: 20 },
        { width: 24 },
      ],
    },
  ).toFile(`${safeFile}-${dateStamp}.xlsx`);
}

