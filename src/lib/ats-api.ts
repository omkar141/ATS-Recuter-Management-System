import type { BenchRecord, CandidateRecord, CompanyEntityType, CompanyRecord, CustomFieldValues, FormConfig, FormFieldConfig, H1BRecord, HotlistRecord, InterviewRecord, MasterDataOption, OfferRecord, PlacementRecord, RecordActivity, RecordRow, RequirementRecord, RequirementRecruiter, SectionId, SubmissionRecord } from "@/lib/ats-data";

type NewRecord = {
  module: SectionId;
  name: string;
  detail: string;
  email?: string;
  status: string;
};

export type RecordChanges = Partial<Pick<RecordRow, "name" | "detail" | "email" | "status">>;

export type UploadedFile = import("@/lib/ats-data").RecordFile;

export class ApiError extends Error {
  fieldErrors?: Record<string, string>;
  status: number;

  constructor(message: string, status: number, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`/backend-api/ats${path}`, {
    ...init,
    cache: "no-store",
    headers,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string; fieldErrors?: Record<string, string> } | null;
    throw new ApiError(payload?.message ?? "The API request could not be completed.", response.status, payload?.fieldErrors);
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

export function getRecordActivity(id: string) {
  return request<RecordActivity[]>(`/records/${encodeURIComponent(id)}/activity`);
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

export function getCompany(id: string) {
  return request<CompanyRecord>(`/companies/${encodeURIComponent(id)}`);
}

export function getCompanies() {
  return request<Array<{ id: string; name: string; dba: string | null; entity_type: CompanyEntityType }>>("/companies");
}

export function createCompany(input: {
  entity_type: CompanyEntityType;
  data: Record<string, unknown>;
  repeats: CompanyRecord["repeats"];
  draft: boolean;
  custom_fields?: CustomFieldValues;
}) {
  return request<CompanyRecord>("/companies", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCompany(id: string, input: {
  entity_type: CompanyEntityType;
  version: number;
  data: Record<string, unknown>;
  repeats: CompanyRecord["repeats"];
  draft: boolean;
  custom_fields?: CustomFieldValues;
}) {
  return request<CompanyRecord>(`/companies/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function getCandidate(id: string) {
  return request<CandidateRecord>(`/candidates/${encodeURIComponent(id)}`);
}

export function parseResume(id: string) {
  return request<{ suggestions: Partial<Pick<CandidateRecord, "first_name" | "middle_name" | "last_name" | "email" | "phone" | "linkedin_url">> }>(
    `/uploads/${encodeURIComponent(id)}/parse-resume`,
    { method: "POST" },
  );
}

export function createCandidate(input: {
  data: Record<string, unknown>;
  repeats: CandidateRecord["repeats"];
  draft: boolean;
  custom_fields?: CustomFieldValues;
}) {
  return request<CandidateRecord>("/candidates", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCandidate(id: string, input: {
  version: number;
  data: Record<string, unknown>;
  repeats: CandidateRecord["repeats"];
  draft: boolean;
  custom_fields?: CustomFieldValues;
}) {
  return request<CandidateRecord>(`/candidates/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function getRequirement(id: string) {
  return request<RequirementRecord>(`/requirements/${encodeURIComponent(id)}`);
}

export function getRequirementLookups() {
  return request<{
    companies: Array<{ id: string; name: string; dba: string | null; entity_type: CompanyEntityType }>;
    users: Array<{ id: string; name: string; email: string }>;
  }>("/requirements/lookups");
}

export function createRequirement(input: {
  data: Record<string, unknown>;
  recruiters: RequirementRecruiter[];
  draft: boolean;
  custom_fields?: CustomFieldValues;
}) {
  return request<RequirementRecord>("/requirements", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateRequirement(id: string, input: {
  version: number;
  data: Record<string, unknown>;
  recruiters: RequirementRecruiter[];
  draft: boolean;
  custom_fields?: CustomFieldValues;
}) {
  return request<RequirementRecord>(`/requirements/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function getSubmission(id: string) {
  return request<SubmissionRecord>(`/submissions/${encodeURIComponent(id)}`);
}

export function getSubmissionLookups() {
  return request<{
    candidates: Array<{
      id: string;
      name: string;
      work_auth: string | null;
      city: string | null;
      state: string | null;
      relocation: string | null;
      total_exp: number | null;
      availability: string | null;
      resume_file: UploadedFile | null;
    }>;
    requirements: Array<{ id: string; name: string; client_id: string | null }>;
    contacts: Array<{ id: string; company_id: string; name: string | null; email: string | null }>;
  }>("/submissions/lookups");
}

export function createSubmission(input: { data: Record<string, unknown>; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<SubmissionRecord>("/submissions", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateSubmission(id: string, input: { version: number; data: Record<string, unknown>; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<SubmissionRecord>(`/submissions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function getInterview(id: string) {
  return request<InterviewRecord>(`/interviews/${encodeURIComponent(id)}`);
}

export function getInterviewLookups() {
  return request<{
    submissions: Array<{ id: string; name: string; stage: string }>;
    users: Array<{ id: string; name: string; email: string }>;
  }>("/interviews/lookups");
}

export function createInterview(input: { data: Record<string, unknown>; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<InterviewRecord>("/interviews", { method: "POST", body: JSON.stringify(input) });
}

export function updateInterview(id: string, input: { version: number; data: Record<string, unknown>; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<InterviewRecord>(`/interviews/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function getOffer(id: string) {
  return request<OfferRecord>(`/offers/${encodeURIComponent(id)}`);
}

export function getOfferLookups() {
  return request<{ submissions: Array<{ id: string; name: string; stage: string }> }>("/offers/lookups");
}

export function createOffer(input: { data: Record<string, unknown>; onboarding: OfferRecord["onboarding"]; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<OfferRecord>("/offers", { method: "POST", body: JSON.stringify({ ...input, data: { ...input.data, onboarding: input.onboarding } }) });
}

export function updateOffer(id: string, input: { version: number; data: Record<string, unknown>; onboarding: OfferRecord["onboarding"]; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<OfferRecord>(`/offers/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ ...input, data: { ...input.data, onboarding: input.onboarding } }) });
}

export function startPlacement(id: string, version: number) {
  return request<RecordRow>(`/offers/${encodeURIComponent(id)}/start-placement`, {
    method: "POST",
    body: JSON.stringify({ version }),
  });
}

export function getPlacement(id: string) {
  return request<PlacementRecord>(`/placements/${encodeURIComponent(id)}`);
}

export function updatePlacement(id: string, input: { version: number; status: string }) {
  return request<PlacementRecord>(`/placements/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function getBench(id: string) {
  return request<BenchRecord>(`/bench/${encodeURIComponent(id)}`);
}

export function getBenchLookups() {
  return request<{
    candidates: Array<{ id: string; name: string; work_auth: string | null; city: string | null; state: string | null; availability: string | null; skills: string | null }>;
    users: Array<{ id: string; name: string }>;
  }>("/bench/lookups");
}

export function createBench(input: { data: Record<string, unknown>; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<BenchRecord>("/bench", { method: "POST", body: JSON.stringify(input) });
}

export function updateBench(id: string, input: { version: number; data: Record<string, unknown>; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<BenchRecord>(`/bench/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function getHotlist(id: string) {
  return request<HotlistRecord>(`/hotlists/${encodeURIComponent(id)}`);
}

export function getHotlistLookups() {
  return request<{ candidates: Array<{ id: string; name: string; skills: string | null; work_auth: string | null; city: string | null; state: string | null; consent_given: boolean | null; do_not_contact: boolean }> }>("/hotlists/lookups");
}

export function createHotlist(input: { data: Record<string, unknown>; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<HotlistRecord>("/hotlists", { method: "POST", body: JSON.stringify(input) });
}

export function updateHotlist(id: string, input: { version: number; data: Record<string, unknown>; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<HotlistRecord>(`/hotlists/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function getH1B(id: string) {
  return request<H1BRecord>(`/h1b/${encodeURIComponent(id)}`);
}

export function getH1BLookups() {
  return request<{
    candidates: Array<{ id: string; name: string }>;
    clients: Array<{ id: string; name: string }>;
    requirements: Array<{ id: string; name: string }>;
    users: Array<{ id: string; name: string }>;
  }>("/h1b/lookups");
}

export function createH1B(input: { data: Record<string, unknown>; documents: H1BRecord["documents"]; costs: H1BRecord["costs"]; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<H1BRecord>("/h1b", { method: "POST", body: JSON.stringify(input) });
}

export function updateH1B(id: string, input: { version: number; data: Record<string, unknown>; documents: H1BRecord["documents"]; costs: H1BRecord["costs"]; draft: boolean; custom_fields?: CustomFieldValues }) {
  return request<H1BRecord>(`/h1b/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function revealH1B(id: string, fields: string[], reason: string) {
  return request<{ personal: Record<string, string | null> }>(`/h1b/${encodeURIComponent(id)}/reveal`, {
    method: "POST",
    body: JSON.stringify({ fields, reason }),
  });
}

export function getMasterData(includeInactive = false) {
  return request<Record<string, MasterDataOption[]>>(`/master-data${includeInactive ? "?includeInactive=true" : ""}`);
}

export function addMasterData(key: string, value: string, label = value) {
  return request<MasterDataOption>("/master-data", {
    method: "POST",
    body: JSON.stringify({ key, value, label }),
  });
}

export function updateMasterData(id: string, changes: { label?: string; position?: number; is_active?: boolean }) {
  return request<void>(`/master-data/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

export function getFormConfigs() {
  return request<Record<string, FormConfig>>("/form-configs");
}

export function getFormConfig(moduleName: string) {
  return request<FormConfig>(`/form-configs/${encodeURIComponent(moduleName)}`);
}

export function saveFormConfig(moduleName: string, fields: FormFieldConfig[], removedFields: string[] = []) {
  return request<FormConfig>(`/form-configs/${encodeURIComponent(moduleName)}`, {
    method: "PUT",
    body: JSON.stringify({ fields, removedFields }),
  });
}

export function resetFormConfig(moduleName: string) {
  return request<FormConfig>(`/form-configs/${encodeURIComponent(moduleName)}/reset`, {
    method: "POST",
  });
}

export type AccessRole = {
  role_key: string;
  name: string;
  description: string;
  permissions: Record<string, string[]>;
  is_system: boolean;
};

export type AccessUser = {
  id: string;
  name: string;
  email: string;
  system_role: string;
  role_key: string | null;
  access_role: string | null;
};

export function getAccessRoles() { return request<AccessRole[]>("/access/roles"); }
export function getAccessUsers() { return request<AccessUser[]>("/access/users"); }
export function getMyAccess() { return request<{ roleKey: string | null; permissions: Record<string, string[]> | null }>("/access/me"); }
export function createAccessRole(input: Pick<AccessRole, "role_key" | "name" | "description" | "permissions">) {
  return request<AccessRole>("/access/roles", { method: "POST", body: JSON.stringify({ roleKey: input.role_key, name: input.name, description: input.description, permissions: input.permissions }) });
}
export function updateAccessRole(roleKey: string, input: Partial<Pick<AccessRole, "name" | "description" | "permissions">>) {
  return request<{ ok: true }>(`/access/roles/${encodeURIComponent(roleKey)}`, { method: "PATCH", body: JSON.stringify(input) });
}
export function deleteAccessRole(roleKey: string) {
  return request<void>(`/access/roles/${encodeURIComponent(roleKey)}`, { method: "DELETE" });
}
export function createAccessUser(input: { name: string; email: string; password: string; roleKey: string }) {
  return request<AccessUser>("/access/users", { method: "POST", body: JSON.stringify(input) });
}
export function assignUserAccessRole(userId: string, roleKey: string | null) {
  return request<void>(`/access/users/${encodeURIComponent(userId)}/role`, { method: "PUT", body: JSON.stringify({ roleKey }) });
}

export function deleteRecord(id: string) {
  return request<void>(`/records/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function uploadDocument(file: File, onProgress?: (progress: number) => void): Promise<UploadedFile> {
  const formData = new FormData();
  formData.append("file", file);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/backend-api/ats/uploads");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onerror = () => reject(new ApiError("The file upload could not be completed.", 0));
    xhr.onload = () => {
      let payload: unknown;
      try {
        payload = JSON.parse(xhr.responseText || "null") as unknown;
      } catch {
        reject(new ApiError("The file upload returned an invalid response.", xhr.status));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        const message = payload !== null && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
          ? payload.message
          : "The file upload could not be completed.";
        reject(new ApiError(message, xhr.status));
        return;
      }
      if (payload === null || typeof payload !== "object" || !("id" in payload) || !("name" in payload)) {
        reject(new ApiError("The file upload returned an invalid response.", xhr.status));
        return;
      }
      resolve(payload as UploadedFile);
    };
    xhr.send(formData);
  });
}

export async function downloadDocument(id: string) {
  const response = await fetch(`/backend-api/ats/uploads/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(payload?.message ?? "The file download could not be completed.");
  }
  return response.blob();
}

export function deleteDocument(id: string) {
  return request<void>(`/uploads/${encodeURIComponent(id)}`, { method: "DELETE" });
}
