"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  X,
} from "lucide-react";
import { CreateDialog } from "@/components/ats/create-dialog";
import { CompanyFormDialog } from "@/components/ats/company-form-dialog";
import { CompanyRecordDrawer } from "@/components/ats/company-record-drawer";
import { CandidateFormDialog } from "@/components/ats/candidate-form-dialog";
import { CandidateRecordDrawer } from "@/components/ats/candidate-record-drawer";
import { RequirementFormDialog } from "@/components/ats/requirement-form-dialog";
import { RequirementRecordDrawer } from "@/components/ats/requirement-record-drawer";
import { SubmissionFormDialog } from "@/components/ats/submission-form-dialog";
import { SubmissionRecordDrawer } from "@/components/ats/submission-record-drawer";
import { H1BFormDialog } from "@/components/ats/h1b-form-dialog";
import { H1BRecordDrawer } from "@/components/ats/h1b-record-drawer";
import { InterviewOfferFormDialog } from "@/components/ats/interview-offer-form-dialog";
import { InterviewOfferRecordDrawer } from "@/components/ats/interview-offer-record-drawer";
import { PlacementRecordDrawer } from "@/components/ats/placement-record-drawer";
import { BenchHotlistFormDialog } from "@/components/ats/bench-hotlist-form-dialog";
import { BenchHotlistRecordDrawer } from "@/components/ats/bench-hotlist-record-drawer";
import { EmailTemplatesManager } from "@/components/admin/email-templates-manager";
import { FormBuilder } from "@/components/admin/form-builder";
import { MasterDataManager } from "@/components/admin/master-data-manager";
import { RoleAccessManager } from "@/components/admin/role-access-manager";
import { Dashboard } from "@/components/ats/dashboard";
import { ReportsPage } from "@/components/ats/reports-page";
import { ModulePage } from "@/components/ats/module-page";
import { RecordDrawer } from "@/components/ats/record-drawer";
import { WorkspaceSidebar, type WorkspaceUser } from "@/components/ats/workspace-sidebar";
import { WorkspaceTopbar } from "@/components/ats/workspace-topbar";
import { applyBrandingCssVars, DEFAULT_BRANDING, loadWorkspaceBranding, resolveIsDark, saveWorkspaceBranding, type WorkspaceBranding } from "@/lib/workspace-branding";
import { ANALYTICS_MODULES } from "@/lib/ats-analytics";
import { defaultRows, sections, type BenchRecord, type CandidateRecord, type CompanyRecord, type CustomFieldValues, type FormConfig, type H1BRecord, type HotlistRecord, type InterviewRecord, type OfferRecord, type PlacementRecord, type RecordActivity, type RecordRow, type RequirementRecord, type SectionId, type SubmissionRecord } from "@/lib/ats-data";
import { createBench, createCandidate, createCompany, createH1B, createHotlist, createInterview, createOffer, createRecord as createRecordRequest, createRequirement, createSubmission, deleteRecord as deleteRecordRequest, getBench, getCandidate, getCompany, getFormConfigs, getH1B, getHotlist, getInterview, getMyAccess, getOffer, getPlacement, getRecords, getRequirement, getSubmission, startPlacement as startPlacementRequest, updateBench, updateCandidate, updateCompany, updateH1B, updateHotlist, updateInterview, updateOffer, updatePlacement as updatePlacementRequest, updateRecord as updateRecordRequest, updateRequirement, updateSubmission, type RecordChanges } from "@/lib/ats-api";

const EMPTY_ACTIVITY: RecordActivity[] = [];

export default function AtsWorkspace({
  user,
  demoMode = false,
}: {
  user: WorkspaceUser;
  demoMode?: boolean;
}) {
  const [activeSection, setActiveSection] = useState<SectionId>("Dashboard");
  const [search, setSearch] = useState("");
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [branding, setBranding] = useState<WorkspaceBranding>(DEFAULT_BRANDING);
  const [selectedRecord, setSelectedRecord] = useState<RecordRow | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<CompanyRecord | null>(null);
  const [isCompanyFormOpen, setIsCompanyFormOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateRecord | null>(null);
  const [isCandidateFormOpen, setIsCandidateFormOpen] = useState(false);
  const [selectedRequirement, setSelectedRequirement] = useState<RequirementRecord | null>(null);
  const [isRequirementFormOpen, setIsRequirementFormOpen] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState<SubmissionRecord | null>(null);
  const [isSubmissionFormOpen, setIsSubmissionFormOpen] = useState(false);
  const [selectedH1B, setSelectedH1B] = useState<H1BRecord | null>(null);
  const [isH1BFormOpen, setIsH1BFormOpen] = useState(false);
  const [selectedInterview, setSelectedInterview] = useState<InterviewRecord | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<OfferRecord | null>(null);
  const [isWorkflowFormOpen, setIsWorkflowFormOpen] = useState(false);
  const [selectedPlacement, setSelectedPlacement] = useState<PlacementRecord | null>(null);
  const [selectedBench, setSelectedBench] = useState<BenchRecord | null>(null);
  const [selectedHotlist, setSelectedHotlist] = useState<HotlistRecord | null>(null);
  const [isBenchHotlistFormOpen, setIsBenchHotlistFormOpen] = useState(false);
  const [records, setRecords] = useState<Partial<Record<SectionId, RecordRow[]>>>(demoMode ? defaultRows : {});
  const [recordActivity, setRecordActivity] = useState<Record<string, RecordActivity[]>>({});
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [recordsError, setRecordsError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const toastTimer = useRef<number | null>(null);

  function showToast(message: string, type: "success" | "error" = "success") {
    setToast({ message, type });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(!demoMode);
  const [analyticsError, setAnalyticsError] = useState("");
  const [formConfigs, setFormConfigs] = useState<Record<string, FormConfig>>({});
  const [workspaceUser, setWorkspaceUser] = useState(() => user.role === "admin" ? user : { ...user, permissions: {} });
  const recordRequestId = useRef(0);

  async function reloadFormConfigs() {
    if (demoMode) return;
    try {
      const configs = await getFormConfigs();
      setFormConfigs(configs);
    } catch {
      // Keep the last working configuration if a refresh fails.
    }
  }

  useEffect(() => {
    const loaded = loadWorkspaceBranding();
    setBranding(loaded);
    applyBrandingCssVars(loaded);
    setDarkMode(resolveIsDark(loaded.themeMode));
  }, []);

  function updateBranding(next: WorkspaceBranding) {
    setBranding(next);
    applyBrandingCssVars(next);
    setDarkMode(resolveIsDark(next.themeMode));
  }

  function toggleTheme() {
    const nextDark = !darkMode;
    setDarkMode(nextDark);
    const nextBranding: WorkspaceBranding = { ...branding, themeMode: nextDark ? "dark" : "light" };
    setBranding(nextBranding);
    saveWorkspaceBranding(nextBranding);
  }

  useEffect(() => {
    if (demoMode) return;
    getMyAccess()
      .then(({ roleKey, permissions }) => setWorkspaceUser((current) => ({
        ...current,
        role: roleKey === "admin" || roleKey === "superadmin" ? "admin" : current.role,
        permissions,
      })))
      .catch(() => undefined);
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) return;
    getFormConfigs()
      .then((configs) => setFormConfigs(configs))
      .catch(() => undefined);
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) return;

    let active = true;
    Promise.all(ANALYTICS_MODULES.map(async (section) => [section, await getRecords(section)] as const))
      .then((entries) => {
        if (!active) return;
        const loaded = Object.fromEntries(entries) as Partial<Record<SectionId, RecordRow[]>>;
        setRecords((current) => ({ ...current, ...loaded }));
      })
      .catch((error: unknown) => {
        if (active) setAnalyticsError(error instanceof Error ? error.message : "Could not load analytics data.");
      })
      .finally(() => {
        if (active) setIsLoadingAnalytics(false);
      });

    return () => { active = false; };
  }, [demoMode]);

  const activeConfig = sections.find((section) => section.id === activeSection) ?? sections[0];
  const ActiveIcon = activeConfig.icon;

  function loadRecords(section: SectionId) {
    if (demoMode || section === "Dashboard") return;
    const requestId = ++recordRequestId.current;
    setIsLoadingRecords(true);
    setRecordsError("");

    getRecords(section)
      .then((rows) => {
        if (requestId === recordRequestId.current) setRecords((current) => ({ ...current, [section]: rows }));
      })
      .catch((error: unknown) => {
        if (requestId === recordRequestId.current) setRecordsError(error instanceof Error ? error.message : "Could not load records.");
      })
      .finally(() => {
        if (requestId === recordRequestId.current) setIsLoadingRecords(false);
      });
  }

  function navigate(section: SectionId) {
    if (["H1B", "Admin", "Form Builder", "Roles & Users", "Email Templates"].includes(section) && user.role !== "admin") return;
    if (workspaceUser.permissions && section !== "Dashboard" && section !== "My Work" && section !== "Reports") {
      const actions = workspaceUser.permissions[section] ?? [];
      if (!actions.includes("view") && !actions.includes("manage")) return;
    }
    setActiveSection(section);
    setIsMobileNavOpen(false);
    setSearch("");
    if (section === "Dashboard" || section === "Reports" || section === "Admin" || section === "Form Builder" || section === "Roles & Users" || section === "Email Templates") {
      recordRequestId.current++;
      setIsLoadingRecords(false);
    } else {
      loadRecords(section);
    }
  }

  function clearSelections() {
    setSelectedRecord(null);
    setSelectedCompany(null);
    setSelectedCandidate(null);
    setSelectedRequirement(null);
    setSelectedSubmission(null);
    setSelectedH1B(null);
    setSelectedInterview(null);
    setSelectedOffer(null);
    setSelectedPlacement(null);
    setSelectedBench(null);
    setSelectedHotlist(null);
  }

  function startCreate() {
    const targetSection = activeSection === "Dashboard" ? "Candidates" : activeSection;
    if (targetSection === "My Work") return;
    clearSelections();
    if (activeSection === "Dashboard") {
      setActiveSection(targetSection);
      loadRecords(targetSection);
    }
    if (targetSection === "Clients & Vendors" && !demoMode) {
      setIsCompanyFormOpen(true);
      return;
    }
    if (targetSection === "Candidates" && !demoMode) {
      setIsCandidateFormOpen(true);
      return;
    }
    if (targetSection === "Requirements" && !demoMode) {
      setIsRequirementFormOpen(true);
      return;
    }
    if (targetSection === "Submissions" && !demoMode) {
      setIsSubmissionFormOpen(true);
      return;
    }
    if (targetSection === "H1B" && !demoMode && user.role === "admin") {
      setIsH1BFormOpen(true);
      return;
    }
    if (targetSection === "Interviews & Offers" && !demoMode) {
      setIsWorkflowFormOpen(true);
      return;
    }
    if ((targetSection === "Bench" || targetSection === "Hotlists") && !demoMode) {
      setIsBenchHotlistFormOpen(true);
      return;
    }
    setIsCreateOpen(true);
  }

  async function saveCompany(input: {
    entity_type: "client" | "vendor";
    data: Record<string, unknown>;
    repeats: CompanyRecord["repeats"];
    draft: boolean;
    version?: number;
    custom_fields?: CustomFieldValues;
  }, existing?: CompanyRecord) {
    const saved = existing
      ? await updateCompany(existing.id, {
        entity_type: input.entity_type,
        version: input.version ?? existing.version,
        data: input.data,
        repeats: input.repeats,
        draft: input.draft,
        custom_fields: input.custom_fields,
      })
      : await createCompany({
        entity_type: input.entity_type,
        data: input.data,
        repeats: input.repeats,
        draft: input.draft,
        custom_fields: input.custom_fields,
      });
    const section: SectionId = "Clients & Vendors";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function openRecord(row: RecordRow, section: SectionId = activeSection) {
    if (section === "H1B" && !demoMode && user.role === "admin") {
      try {
        setSelectedH1B(await getH1B(row.id));
      } catch (error) {
        setRecordsError(error instanceof Error ? error.message : "Could not load this H1B case.");
      }
      return;
    }
    if (section === "Submissions" && !demoMode) {
      try {
        setSelectedSubmission(await getSubmission(row.id));
      } catch (error) {
        setRecordsError(error instanceof Error ? error.message : "Could not load this submission.");
      }
      return;
    }
    if (section === "Interviews & Offers" && !demoMode) {
      try {
        if (row.name.startsWith("Interview")) setSelectedInterview(await getInterview(row.id));
        else setSelectedOffer(await getOffer(row.id));
      } catch (error) {
        setRecordsError(error instanceof Error ? error.message : "Could not load this interview or offer.");
      }
      return;
    }
    if (section === "Placements" && !demoMode) {
      try {
        setSelectedPlacement(await getPlacement(row.id));
      } catch (error) {
        setRecordsError(error instanceof Error ? error.message : "Could not load this placement.");
      }
      return;
    }
    if (section === "Bench" && !demoMode) {
      try { setSelectedBench(await getBench(row.id)); }
      catch (error) { setRecordsError(error instanceof Error ? error.message : "Could not load this bench profile."); }
      return;
    }
    if (section === "Hotlists" && !demoMode) {
      try { setSelectedHotlist(await getHotlist(row.id)); }
      catch (error) { setRecordsError(error instanceof Error ? error.message : "Could not load this hotlist."); }
      return;
    }
    if (section === "Requirements" && !demoMode) {
      try {
        setSelectedRequirement(await getRequirement(row.id));
      } catch (error) {
        setRecordsError(error instanceof Error ? error.message : "Could not load this requirement.");
      }
      return;
    }
    if (section === "Candidates" && !demoMode) {
      try {
        setSelectedCandidate(await getCandidate(row.id));
      } catch (error) {
        setRecordsError(error instanceof Error ? error.message : "Could not load this candidate.");
      }
      return;
    }
    if (section === "Clients & Vendors" && !demoMode) {
      try {
        setSelectedCompany(await getCompany(row.id));
      } catch (error) {
        setRecordsError(error instanceof Error ? error.message : "Could not load this company.");
      }
      return;
    }
    setSelectedRecord(row);
  }

  async function saveCandidate(input: {
    data: Record<string, unknown>;
    repeats: CandidateRecord["repeats"];
    draft: boolean;
    version?: number;
    custom_fields?: CustomFieldValues;
  }, existing?: CandidateRecord) {
    const saved = existing
      ? await updateCandidate(existing.id, {
        version: input.version ?? existing.version,
        data: input.data,
        repeats: input.repeats,
        draft: input.draft,
        custom_fields: input.custom_fields,
      })
      : await createCandidate({ data: input.data, repeats: input.repeats, draft: input.draft, custom_fields: input.custom_fields });
    const section: SectionId = "Candidates";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function saveRequirement(input: {
    data: Record<string, unknown>;
    recruiters: RequirementRecord["recruiters"];
    draft: boolean;
    version?: number;
    custom_fields?: CustomFieldValues;
  }, existing?: RequirementRecord) {
    const saved = existing
      ? await updateRequirement(existing.id, {
        version: input.version ?? existing.version,
        data: input.data,
        recruiters: input.recruiters,
        draft: input.draft,
        custom_fields: input.custom_fields,
      })
      : await createRequirement({
        data: input.data,
        recruiters: input.recruiters,
        draft: input.draft,
        custom_fields: input.custom_fields,
      });
    const section: SectionId = "Requirements";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function saveSubmission(input: {
    data: Record<string, unknown>;
    draft: boolean;
    version?: number;
    custom_fields?: CustomFieldValues;
  }, existing?: SubmissionRecord) {
    const saved = existing
      ? await updateSubmission(existing.id, {
        version: input.version ?? existing.version,
        data: input.data,
        draft: input.draft,
        custom_fields: input.custom_fields,
      })
      : await createSubmission({ data: input.data, draft: input.draft, custom_fields: input.custom_fields });
    const section: SectionId = "Submissions";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function saveH1B(input: {
    data: Record<string, unknown>;
    documents: H1BRecord["documents"];
    costs: H1BRecord["costs"];
    draft: boolean;
    version?: number;
    custom_fields?: CustomFieldValues;
  }, existing?: H1BRecord) {
    const saved = existing
      ? await updateH1B(existing.id, {
        version: input.version ?? existing.version,
        data: input.data,
        documents: input.documents,
        costs: input.costs,
        draft: input.draft,
        custom_fields: input.custom_fields,
      })
      : await createH1B({ data: input.data, documents: input.documents, costs: input.costs, draft: input.draft, custom_fields: input.custom_fields });
    const section: SectionId = "H1B";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function saveInterview(input: { data: Record<string, unknown>; draft: boolean; version?: number; custom_fields?: CustomFieldValues }, existing?: InterviewRecord) {
    const saved = existing
      ? await updateInterview(existing.id, { version: input.version ?? existing.version, data: input.data, draft: input.draft, custom_fields: input.custom_fields })
      : await createInterview({ data: input.data, draft: input.draft, custom_fields: input.custom_fields });
    const section: SectionId = "Interviews & Offers";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function saveOffer(input: { data: Record<string, unknown>; onboarding: OfferRecord["onboarding"]; draft: boolean; version?: number; custom_fields?: CustomFieldValues }, existing?: OfferRecord) {
    const saved = existing
      ? await updateOffer(existing.id, { version: input.version ?? existing.version, data: input.data, onboarding: input.onboarding, draft: input.draft, custom_fields: input.custom_fields })
      : await createOffer({ data: input.data, onboarding: input.onboarding, draft: input.draft, custom_fields: input.custom_fields });
    const section: SectionId = "Interviews & Offers";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function startPlacement(record: OfferRecord) {
    setRecordsError("");
    try {
      const placement = await startPlacementRequest(record.id, record.version);
      setSelectedOffer(null);
      navigate("Placements");
      setSelectedPlacement(await getPlacement(placement.id));
    } catch (error) {
      setRecordsError(error instanceof Error ? error.message : "Could not start this placement.");
    }
  }

  async function savePlacement(status: string, version: number) {
    if (!selectedPlacement) throw new Error("Placement is not available.");
    const saved = await updatePlacementRequest(selectedPlacement.id, { status, version });
    const section: SectionId = "Placements";
    setRecords((current) => ({
      ...current,
      [section]: (current[section] ?? []).map((row) => row.id === saved.id ? saved : row),
    }));
    setSelectedPlacement(saved);
    return saved;
  }

  async function saveBench(input: { data: Record<string, unknown>; draft: boolean; version?: number; custom_fields?: CustomFieldValues }, existing?: BenchRecord) {
    const saved = existing
      ? await updateBench(existing.id, { version: input.version ?? existing.version, data: input.data, draft: input.draft, custom_fields: input.custom_fields })
      : await createBench({ data: input.data, draft: input.draft, custom_fields: input.custom_fields });
    const section: SectionId = "Bench";
    setRecords((current) => ({ ...current, [section]: existing
      ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
      : [saved, ...(current[section] ?? [])] }));
    return saved;
  }

  async function saveHotlist(input: { data: Record<string, unknown>; draft: boolean; version?: number; custom_fields?: CustomFieldValues }, existing?: HotlistRecord) {
    const saved = existing
      ? await updateHotlist(existing.id, { version: input.version ?? existing.version, data: input.data, draft: input.draft, custom_fields: input.custom_fields })
      : await createHotlist({ data: input.data, draft: input.draft, custom_fields: input.custom_fields });
    const section: SectionId = "Hotlists";
    setRecords((current) => ({ ...current, [section]: existing
      ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
      : [saved, ...(current[section] ?? [])] }));
    return saved;
  }

  async function saveRecord(name: string, detail: string, email?: string) {
    setSaveError("");
    const targetSection = activeSection === "Dashboard" ? "Candidates" : activeSection;
    if (demoMode) {
      const nextRow: RecordRow = {
        id: `${targetSection.slice(0, 3).toUpperCase()}-${String((records[targetSection]?.length ?? 0) + 1).padStart(5, "0")}`,
        name,
        detail: detail || "Details to be added",
        ...(email ? { email } : {}),
        status: targetSection === "My Work" ? "Upcoming" : targetSection === "Requirements" ? "Active" : "New",
        owner: user.name,
        updated: "Just now",
      };
      setRecords((current) => ({ ...current, [targetSection]: [nextRow, ...(current[targetSection] ?? [])] }));
      const changes = {
        name: { from: null, to: name },
        detail: { from: null, to: detail || "Details to be added" },
        ...(email ? { email: { from: null, to: email } } : {}),
        status: { from: null, to: targetSection === "My Work" ? "Upcoming" : targetSection === "Requirements" ? "Active" : "New" },
      };
      setRecordActivity((current) => ({
        ...current,
        [nextRow.id]: [{
          id: crypto.randomUUID(),
          action: "created",
          actor: user.name,
          changes,
          createdAt: new Date().toISOString(),
        }],
      }));
      setIsCreateOpen(false);
      showToast(`${activeSection} record created successfully.`);
      return;
    }

    try {
      const nextRow = await createRecordRequest({
        module: targetSection,
        name,
        detail,
        status: targetSection === "My Work" ? "Upcoming" : targetSection === "Requirements" ? "Active" : "New",
        ...(email ? { email } : {}),
      });
      setRecords((current) => ({ ...current, [targetSection]: [nextRow, ...(current[targetSection] ?? [])] }));
      setIsCreateOpen(false);
      showToast(`${activeSection} record created successfully.`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save this record.");
    }
  }

  async function updateRecord(row: RecordRow, changes: RecordChanges) {
    if (demoMode) {
      const nextRow: RecordRow = {
        ...row,
        name: changes.name?.trim() ?? row.name,
        detail: changes.detail?.trim() ?? row.detail,
        email: changes.email !== undefined ? changes.email.trim() || undefined : row.email,
        status: changes.status?.trim() ?? row.status,
        updated: "Just now",
      };
      const activityChanges: RecordActivity["changes"] = {};
      for (const key of ["name", "detail", "email", "status"] as const) {
        const previous = row[key] ?? null;
        const next = nextRow[key] ?? null;
        if (previous !== next) activityChanges[key] = { from: previous, to: next };
      }
      if (Object.keys(activityChanges).length > 0) {
        const activity: RecordActivity = {
          id: crypto.randomUUID(),
          action: "updated",
          actor: user.name,
          changes: activityChanges,
          createdAt: new Date().toISOString(),
        };
        setRecordActivity((current) => ({
          ...current,
          [row.id]: [activity, ...(current[row.id] ?? [])],
        }));
      }
      setRecords((current) => ({
        ...current,
        [activeSection]: (current[activeSection] ?? []).map((record) => record.id === row.id ? nextRow : record),
      }));
      setSelectedRecord(nextRow);
      return nextRow;
    }

    const updatedRow = await updateRecordRequest(row.id, changes);
    setRecords((current) => ({
      ...current,
      [activeSection]: (current[activeSection] ?? []).map((record) => record.id === row.id ? updatedRow : record),
    }));
    setSelectedRecord(null);
    showToast(`${activeSection} record updated successfully.`);
    return updatedRow;
  }

  function canDeleteModule(moduleName: SectionId) {
    if (demoMode || (moduleName === "H1B" && user.role !== "admin")) return false;
    if (user.role === "admin") return true;
    const actions = workspaceUser.permissions?.[moduleName] ?? [];
    return actions.includes("delete") || actions.includes("manage");
  }

  async function deleteWorkspaceRecord(id: string, moduleName: SectionId) {
    await deleteRecordRequest(id);
    setRecords((current) => ({ ...current, [moduleName]: (current[moduleName] ?? []).filter((row) => row.id !== id) }));
    clearSelections();
    showToast(`${moduleName} record deleted successfully.`);
  }

  return <div className={`workspace ${darkMode ? "theme-dark" : ""}`}>
    <WorkspaceSidebar
      activeSection={activeSection}
      user={workspaceUser}
      branding={branding}
      isMobileNavOpen={isMobileNavOpen}
      onNavigate={navigate}
      onCloseMobileNav={() => setIsMobileNavOpen(false)}
    />
    <main className="main-area">
      <WorkspaceTopbar
        user={user}
        activeSection={activeSection}
        demoMode={demoMode}
        search={search}
        darkMode={darkMode}
        onSearchChange={setSearch}
        onToggleTheme={toggleTheme}
        onOpenMobileNav={() => setIsMobileNavOpen(true)}
      />
      <div className="page-scroll">
        <div className="page-context"><span className="context-icon"><ActiveIcon size={15} /></span><span>{activeSection === "Dashboard" ? "Overview" : activeSection === "Admin" ? "Settings" : activeSection}</span><ChevronRight size={13} /><span className="muted-context">Workspace</span></div>
        {activeSection === "Dashboard"
          ? <Dashboard onNavigate={navigate} userName={user.name} data={records} isLoading={isLoadingAnalytics} error={analyticsError} />
          : activeSection === "Reports"
            ? <ReportsPage
              data={records}
              isLoading={isLoadingAnalytics}
              error={analyticsError}
              onNavigate={navigate}
              onOpenRecord={(section, row) => { navigate(section); void openRecord(row, section); }}
            />
            : activeSection === "Form Builder" && user.role === "admin"
              ? <section className="master-data-page"><div className="module-heading"><div><div className="breadcrumb">Operations <span>›</span> Form Builder</div><h1>Form Builder</h1><p>Add, edit, reorder, hide, or remove fields across every ATS module. Changes save directly to the database.</p></div></div><FormBuilder onConfigSaved={() => reloadFormConfigs()} /></section>
            : activeSection === "Roles & Users" && user.role === "admin"
              ? <section className="master-data-page"><div className="module-heading"><div><div className="breadcrumb">Operations <span>›</span> Roles &amp; Users</div><h1>Roles &amp; Users</h1><p>Create accounts, define custom role profiles, and control per-module permissions.</p></div></div><RoleAccessManager /></section>
            : activeSection === "Email Templates" && user.role === "admin"
              ? <section className="master-data-page"><div className="module-heading"><div><div className="breadcrumb">Operations <span>›</span> Email Templates</div><h1>Email Templates</h1><p>Design reusable email templates for every module with automatic record merge tags.</p></div></div><EmailTemplatesManager /></section>
            : activeSection === "Admin" && user.role === "admin"
            ? <MasterDataManager branding={branding} onBrandingChange={updateBranding} />
            : <ModulePage key={activeSection} section={activeConfig} rows={records[activeSection] ?? []} search={search} onCreate={startCreate} onOpen={openRecord} isLoading={isLoadingRecords} error={recordsError} onClearSearch={() => setSearch("")} onNotify={showToast} />}
        <footer className="app-footer"><span>{demoMode ? "Development demo · Changes are temporary" : "StaffFlow ATS · Powered by AWS Amplify Gen 3 & PostgreSQL 17"}</span><span>Recruiting workspace</span></footer>
      </div>
    </main>
    {isCreateOpen && <CreateDialog section={activeSection} onClose={() => { setIsCreateOpen(false); setSaveError(""); }} onSave={saveRecord} error={saveError} demoMode={demoMode} />}
    {isCompanyFormOpen && !demoMode && <CompanyFormDialog
      initialRecord={selectedCompany ?? undefined}
      userName={user.name}
      userRole={user.role}
      formConfig={formConfigs["Clients & Vendors"]}
      onCancel={() => setIsCompanyFormOpen(false)}
      onSave={(input) => saveCompany(input, selectedCompany ?? undefined)}
      onSaved={() => { const isEdit = Boolean(selectedCompany); setIsCompanyFormOpen(false); setSelectedCompany(null); showToast(isEdit ? "Client/Vendor updated successfully." : "Client/Vendor created successfully."); }}
    />}
    {isCandidateFormOpen && !demoMode && <CandidateFormDialog
      initialRecord={selectedCandidate ?? undefined}
      userName={user.name}
      userRole={user.role}
      formConfig={formConfigs["Candidates"]}
      onCancel={() => setIsCandidateFormOpen(false)}
      onSave={(input) => saveCandidate(input, selectedCandidate ?? undefined)}
      onSaved={() => { const isEdit = Boolean(selectedCandidate); setIsCandidateFormOpen(false); setSelectedCandidate(null); showToast(isEdit ? "Candidate updated successfully." : "Candidate created successfully."); }}
    />}
    {isRequirementFormOpen && !demoMode && <RequirementFormDialog
      initialRecord={selectedRequirement ?? undefined}
      user={user}
      formConfig={formConfigs["Requirements"]}
      onCancel={() => setIsRequirementFormOpen(false)}
      onSave={(input) => saveRequirement(input, selectedRequirement ?? undefined)}
      onSaved={() => { const isEdit = Boolean(selectedRequirement); setIsRequirementFormOpen(false); setSelectedRequirement(null); showToast(isEdit ? "Requirement updated successfully." : "Requirement created successfully."); }}
    />}
    {isSubmissionFormOpen && !demoMode && <SubmissionFormDialog
      initialRecord={selectedSubmission ?? undefined}
      userRole={user.role}
      formConfig={formConfigs["Submissions"]}
      onCancel={() => setIsSubmissionFormOpen(false)}
      onSave={(input) => saveSubmission(input, selectedSubmission ?? undefined)}
      onSaved={() => { const isEdit = Boolean(selectedSubmission); setIsSubmissionFormOpen(false); setSelectedSubmission(null); showToast(isEdit ? "Submission updated successfully." : "Submission created successfully."); }}
    />}
    {isH1BFormOpen && !demoMode && user.role === "admin" && <H1BFormDialog
      initialRecord={selectedH1B ?? undefined}
      userId={user.id ?? ""}
      formConfig={formConfigs["H1B"]}
      onCancel={() => setIsH1BFormOpen(false)}
      onSave={(input) => saveH1B(input, selectedH1B ?? undefined)}
      onSaved={() => { const isEdit = Boolean(selectedH1B); setIsH1BFormOpen(false); setSelectedH1B(null); showToast(isEdit ? "H1B case updated successfully." : "H1B case created successfully."); }}
    />}
    {isWorkflowFormOpen && !demoMode && <InterviewOfferFormDialog
      initialInterview={selectedInterview ?? undefined}
      initialOffer={selectedOffer ?? undefined}
      userRole={user.role}
      interviewFormConfig={formConfigs["Interviews"]}
      offerFormConfig={formConfigs["Offers"]}
      onCancel={() => setIsWorkflowFormOpen(false)}
      onSaveInterview={(input) => saveInterview(input, selectedInterview ?? undefined)}
      onSaveOffer={(input) => saveOffer(input, selectedOffer ?? undefined)}
      onSavedInterview={() => { const isEdit = Boolean(selectedInterview); setIsWorkflowFormOpen(false); setSelectedOffer(null); setSelectedInterview(null); showToast(isEdit ? "Interview updated successfully." : "Interview created successfully."); }}
      onSavedOffer={() => { const isEdit = Boolean(selectedOffer); setIsWorkflowFormOpen(false); setSelectedInterview(null); setSelectedOffer(null); showToast(isEdit ? "Offer updated successfully." : "Offer created successfully."); }}
    />}
    {isBenchHotlistFormOpen && !demoMode && <BenchHotlistFormDialog
      initialBench={selectedBench ?? undefined}
      initialHotlist={selectedHotlist ?? undefined}
      defaultKind={activeSection === "Hotlists" ? "hotlist" : "bench"}
      userRole={user.role}
      benchFormConfig={formConfigs["Bench"]}
      hotlistFormConfig={formConfigs["Hotlists"]}
      onCancel={() => setIsBenchHotlistFormOpen(false)}
      onSaveBench={(input) => saveBench(input, selectedBench ?? undefined)}
      onSaveHotlist={(input) => saveHotlist(input, selectedHotlist ?? undefined)}
      onSavedBench={() => { const isEdit = Boolean(selectedBench); setIsBenchHotlistFormOpen(false); setSelectedHotlist(null); setSelectedBench(null); showToast(isEdit ? "Bench profile updated successfully." : "Bench profile created successfully."); }}
      onSavedHotlist={() => { const isEdit = Boolean(selectedHotlist); setIsBenchHotlistFormOpen(false); setSelectedBench(null); setSelectedHotlist(null); showToast(isEdit ? "Hotlist updated successfully." : "Hotlist created successfully."); }}
    />}
    {selectedCompany && !isCompanyFormOpen && <CompanyRecordDrawer
      record={selectedCompany}
      formConfig={formConfigs["Clients & Vendors"]}
      userRole={user.role}
      onClose={() => setSelectedCompany(null)}
      onEdit={() => setIsCompanyFormOpen(true)}
      onDelete={canDeleteModule("Clients & Vendors") ? () => deleteWorkspaceRecord(selectedCompany.id, "Clients & Vendors") : undefined}
    />}
    {selectedCandidate && !isCandidateFormOpen && <CandidateRecordDrawer
      record={selectedCandidate}
      formConfig={formConfigs["Candidates"]}
      userRole={user.role}
      onClose={() => setSelectedCandidate(null)}
      onEdit={() => setIsCandidateFormOpen(true)}
      onDelete={canDeleteModule("Candidates") ? () => deleteWorkspaceRecord(selectedCandidate.id, "Candidates") : undefined}
    />}
    {selectedRequirement && !isRequirementFormOpen && <RequirementRecordDrawer
      record={selectedRequirement}
      formConfig={formConfigs["Requirements"]}
      userRole={user.role}
      onClose={() => setSelectedRequirement(null)}
      onEdit={() => setIsRequirementFormOpen(true)}
      onDelete={canDeleteModule("Requirements") ? () => deleteWorkspaceRecord(selectedRequirement.id, "Requirements") : undefined}
    />}
    {selectedSubmission && !isSubmissionFormOpen && <SubmissionRecordDrawer
      record={selectedSubmission}
      formConfig={formConfigs["Submissions"]}
      userRole={user.role}
      onClose={() => setSelectedSubmission(null)}
      onEdit={() => setIsSubmissionFormOpen(true)}
      onDelete={canDeleteModule("Submissions") ? () => deleteWorkspaceRecord(selectedSubmission.id, "Submissions") : undefined}
    />}
    {selectedH1B && !isH1BFormOpen && user.role === "admin" && <H1BRecordDrawer
      record={selectedH1B}
      formConfig={formConfigs["H1B"]}
      onClose={() => setSelectedH1B(null)}
      onEdit={() => setIsH1BFormOpen(true)}
      onDelete={canDeleteModule("H1B") ? () => deleteWorkspaceRecord(selectedH1B.id, "H1B") : undefined}
    />}
    {selectedInterview && !isWorkflowFormOpen && <InterviewOfferRecordDrawer
      record={selectedInterview}
      kind="interview"
      formConfig={formConfigs["Interviews"]}
      userRole={user.role}
      onClose={() => setSelectedInterview(null)}
      onEdit={() => setIsWorkflowFormOpen(true)}
      onDelete={canDeleteModule("Interviews & Offers") ? () => deleteWorkspaceRecord(selectedInterview.id, "Interviews & Offers") : undefined}
    />}
    {selectedOffer && !isWorkflowFormOpen && <InterviewOfferRecordDrawer
      record={selectedOffer}
      kind="offer"
      formConfig={formConfigs["Offers"]}
      userRole={user.role}
      onClose={() => setSelectedOffer(null)}
      onEdit={() => setIsWorkflowFormOpen(true)}
      onStartPlacement={() => void startPlacement(selectedOffer)}
      onDelete={canDeleteModule("Interviews & Offers") ? () => deleteWorkspaceRecord(selectedOffer.id, "Interviews & Offers") : undefined}
    />}
    {selectedPlacement && <PlacementRecordDrawer
      record={selectedPlacement}
      onClose={() => setSelectedPlacement(null)}
      onSave={async (status, version) => {
        const saved = await savePlacement(status, version);
        setSelectedPlacement(null);
        showToast("Placement updated successfully.");
        return saved;
      }}
      onDelete={canDeleteModule("Placements") ? () => deleteWorkspaceRecord(selectedPlacement.id, "Placements") : undefined}
    />}
    {selectedBench && !isBenchHotlistFormOpen && <BenchHotlistRecordDrawer
      record={selectedBench}
      kind="bench"
      formConfig={formConfigs["Bench"]}
      userRole={user.role}
      onClose={() => setSelectedBench(null)}
      onEdit={() => setIsBenchHotlistFormOpen(true)}
      onDelete={canDeleteModule("Bench") ? () => deleteWorkspaceRecord(selectedBench.id, "Bench") : undefined}
    />}
    {selectedHotlist && !isBenchHotlistFormOpen && <BenchHotlistRecordDrawer
      record={selectedHotlist}
      kind="hotlist"
      formConfig={formConfigs["Hotlists"]}
      userRole={user.role}
      onClose={() => setSelectedHotlist(null)}
      onEdit={() => setIsBenchHotlistFormOpen(true)}
      onDelete={canDeleteModule("Hotlists") ? () => deleteWorkspaceRecord(selectedHotlist.id, "Hotlists") : undefined}
    />}
    {selectedRecord && <RecordDrawer
      row={selectedRecord}
      demoMode={demoMode}
      initialActivity={recordActivity[selectedRecord.id] ?? EMPTY_ACTIVITY}
      onSave={(changes) => updateRecord(selectedRecord, changes)}
      onDelete={canDeleteModule(activeSection) ? () => deleteWorkspaceRecord(selectedRecord.id, activeSection) : undefined}
      onClose={() => setSelectedRecord(null)}
    />}
    {toast && (
      <div
        role="status"
        aria-live="polite"
        style={{
          position: "fixed",
          top: 20,
          right: 20,
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 16px",
          borderRadius: 10,
          background: toast.type === "error" ? "#991b1b" : "#065f46",
          color: "#ffffff",
          fontSize: 13.5,
          fontWeight: 550,
          boxShadow: "0 12px 30px rgba(0, 0, 0, 0.22)",
          maxWidth: 420,
        }}
      >
        <CheckCircle2 size={18} />
        <span style={{ flex: 1 }}>{toast.message}</span>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => setToast(null)}
          style={{ border: 0, background: "transparent", color: "#fff", padding: 2, display: "grid", placeItems: "center", cursor: "pointer" }}
        >
          <X size={15} />
        </button>
      </div>
    )}
  </div>;
}
