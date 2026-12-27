import type { RecordRow, SectionId } from "@/lib/ats-data";

type NewRecord = {
  module: SectionId;
  name: string;
  detail: string;
  email?: string;
  status: string;
};

export type RecordChanges = Partial<Pick<RecordRow, "name" | "detail" | "email" | "status">>;

export type UploadedFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`/api/ats${path}`, {
    ...init,
    cache: "no-store",
    headers,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(payload?.message ?? "The API request could not be completed.");
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function getRecords(module: SectionId) {
  return request<RecordRow[]>(`/records?module=${encodeURIComponent(module)}`);
}

export function getRecord(id: string) {
  return request<RecordRow>(`/records/${encodeURIComponent(id)}`);
}

export function createRecord(record: NewRecord) {
  return request<RecordRow>("/records", {
    method: "POST",
    body: JSON.stringify(record),
  });
}

export function updateRecord(id: string, changes: RecordChanges) {
  return request<RecordRow>(`/records/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

export function deleteRecord(id: string) {
  return request<void>(`/records/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function uploadDocument(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return request<UploadedFile>("/uploads", {
    method: "POST",
    body: formData,
  });
}

export async function downloadDocument(id: string) {
  const response = await fetch(`/api/ats/uploads/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(payload?.message ?? "The file download could not be completed.");
  }
  return response.blob();
}

export function deleteDocument(id: string) {
  return request<void>(`/uploads/${encodeURIComponent(id)}`, { method: "DELETE" });
}
