"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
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
import { MasterDataManager } from "@/components/admin/master-data-manager";
import { Dashboard } from "@/components/ats/dashboard";
import { ReportsPage } from "@/components/ats/reports-page";
import { ModulePage } from "@/components/ats/module-page";
import { RecordDrawer } from "@/components/ats/record-drawer";
import { WorkspaceSidebar, type WorkspaceUser } from "@/components/ats/workspace-sidebar";
import { WorkspaceTopbar } from "@/components/ats/workspace-topbar";
import { ANALYTICS_MODULES } from "@/lib/ats-analytics";
import { defaultRows, sections, type BenchRecord, type CandidateRecord, type CompanyRecord, type H1BRecord, type HotlistRecord, type InterviewRecord, type OfferRecord, type PlacementRecord, type RecordActivity, type RecordRow, type RequirementRecord, type SectionId, type SubmissionRecord } from "@/lib/ats-data";
import { createBench, createCandidate, createCompany, createH1B, createHotlist, createInterview, createOffer, createRecord as createRecordRequest, createRequirement, createSubmission, getBench, getCandidate, getCompany, getH1B, getHotlist, getInterview, getOffer, getPlacement, getRecords, getRequirement, getSubmission, startPlacement as startPlacementRequest, updateBench, updateCandidate, updateCompany, updateH1B, updateHotlist, updateInterview, updateOffer, updatePlacement as updatePlacementRequest, updateRecord as updateRecordRequest, updateRequirement, updateSubmission, type RecordChanges } from "@/lib/ats-api";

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
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(!demoMode);
  const [analyticsError, setAnalyticsError] = useState("");
  const recordRequestId = useRef(0);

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
    if (section === "H1B" && user.role !== "admin") return;
    setActiveSection(section);
    setIsMobileNavOpen(false);
    setSearch("");
    if (section === "Dashboard" || section === "Reports") {
      recordRequestId.current++;
      setIsLoadingRecords(false);
    } else {
      loadRecords(section);
    }
  }

  function startCreate() {
    const targetSection = activeSection === "Dashboard" ? "Candidates" : activeSection;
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
  }, existing?: CompanyRecord) {
    const saved = existing
      ? await updateCompany(existing.id, {
        entity_type: input.entity_type,
        version: input.version ?? existing.version,
        data: input.data,
        repeats: input.repeats,
        draft: input.draft,
      })
      : await createCompany({
        entity_type: input.entity_type,
        data: input.data,
        repeats: input.repeats,
        draft: input.draft,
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
  }, existing?: CandidateRecord) {
    const saved = existing
      ? await updateCandidate(existing.id, {
        version: input.version ?? existing.version,
        data: input.data,
        repeats: input.repeats,
        draft: input.draft,
      })
      : await createCandidate({ data: input.data, repeats: input.repeats, draft: input.draft });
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
  }, existing?: RequirementRecord) {
    const saved = existing
      ? await updateRequirement(existing.id, {
        version: input.version ?? existing.version,
        data: input.data,
        recruiters: input.recruiters,
        draft: input.draft,
      })
      : await createRequirement({
        data: input.data,
        recruiters: input.recruiters,
        draft: input.draft,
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
  }, existing?: SubmissionRecord) {
    const saved = existing
      ? await updateSubmission(existing.id, {
        version: input.version ?? existing.version,
        data: input.data,
        draft: input.draft,
      })
      : await createSubmission({ data: input.data, draft: input.draft });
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
  }, existing?: H1BRecord) {
    const saved = existing
      ? await updateH1B(existing.id, {
        version: input.version ?? existing.version,
        data: input.data,
        documents: input.documents,
        costs: input.costs,
        draft: input.draft,
      })
      : await createH1B({ data: input.data, documents: input.documents, costs: input.costs, draft: input.draft });
    const section: SectionId = "H1B";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function saveInterview(input: { data: Record<string, unknown>; draft: boolean; version?: number }, existing?: InterviewRecord) {
    const saved = existing
      ? await updateInterview(existing.id, { version: input.version ?? existing.version, data: input.data, draft: input.draft })
      : await createInterview({ data: input.data, draft: input.draft });
    const section: SectionId = "Interviews & Offers";
    setRecords((current) => ({
      ...current,
      [section]: existing
        ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
        : [saved, ...(current[section] ?? [])],
    }));
    return saved;
  }

  async function saveOffer(input: { data: Record<string, unknown>; onboarding: OfferRecord["onboarding"]; draft: boolean; version?: number }, existing?: OfferRecord) {
    const saved = existing
      ? await updateOffer(existing.id, { version: input.version ?? existing.version, data: input.data, onboarding: input.onboarding, draft: input.draft })
      : await createOffer({ data: input.data, onboarding: input.onboarding, draft: input.draft });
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

  async function saveBench(input: { data: Record<string, unknown>; draft: boolean; version?: number }, existing?: BenchRecord) {
    const saved = existing
      ? await updateBench(existing.id, { version: input.version ?? existing.version, data: input.data, draft: input.draft })
      : await createBench({ data: input.data, draft: input.draft });
    const section: SectionId = "Bench";
    setRecords((current) => ({ ...current, [section]: existing
      ? (current[section] ?? []).map((row) => row.id === saved.id ? saved : row)
      : [saved, ...(current[section] ?? [])] }));
    return saved;
  }

  async function saveHotlist(input: { data: Record<string, unknown>; draft: boolean; version?: number }, existing?: HotlistRecord) {
    const saved = existing
      ? await updateHotlist(existing.id, { version: input.version ?? existing.version, data: input.data, draft: input.draft })
      : await createHotlist({ data: input.data, draft: input.draft });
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
    setSelectedRecord(updatedRow);
    return updatedRow;
  }

  return <div className={`workspace ${darkMode ? "theme-dark" : ""}`}>
    <WorkspaceSidebar
      activeSection={activeSection}
      user={user}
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
        onCreate={startCreate}
        onToggleTheme={() => setDarkMode((current) => !current)}
        onOpenMobileNav={() => setIsMobileNavOpen(true)}
        onNavigate={navigate}
      />
      <div className="page-scroll">
        <div className="page-context"><span className="context-icon"><ActiveIcon size={15} /></span><span>{activeSection === "Dashboard" ? "Overview" : activeSection}</span><ChevronRight size={13} /><span className="muted-context">Workspace</span></div>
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
            : activeSection === "Admin" && user.role === "admin"
            ? <MasterDataManager />
            : <ModulePage section={activeConfig} rows={records[activeSection] ?? []} search={search} onCreate={startCreate} onOpen={openRecord} isLoading={isLoadingRecords} error={recordsError} />}
        <footer className="app-footer"><span>{demoMode ? "Development demo · Changes are temporary" : "StaffFlow ATS · Workspace records are stored in MySQL"}</span><span>Need help? <button>Visit the help center</button></span></footer>
      </div>
    </main>
    {isCreateOpen && <CreateDialog section={activeSection} onClose={() => { setIsCreateOpen(false); setSaveError(""); }} onSave={saveRecord} error={saveError} demoMode={demoMode} />}
    {isCompanyFormOpen && !demoMode && <CompanyFormDialog
      initialRecord={selectedCompany ?? undefined}
      userName={user.name}
      onCancel={() => setIsCompanyFormOpen(false)}
      onSave={(input) => saveCompany(input, selectedCompany ?? undefined)}
      onSaved={(record) => { setIsCompanyFormOpen(false); setSelectedCompany(record); }}
    />}
    {isCandidateFormOpen && !demoMode && <CandidateFormDialog
      initialRecord={selectedCandidate ?? undefined}
      userName={user.name}
      onCancel={() => setIsCandidateFormOpen(false)}
      onSave={(input) => saveCandidate(input, selectedCandidate ?? undefined)}
      onSaved={(record) => { setIsCandidateFormOpen(false); setSelectedCandidate(record); }}
    />}
    {isRequirementFormOpen && !demoMode && <RequirementFormDialog
      initialRecord={selectedRequirement ?? undefined}
      user={user}
      onCancel={() => setIsRequirementFormOpen(false)}
      onSave={(input) => saveRequirement(input, selectedRequirement ?? undefined)}
      onSaved={(record) => { setIsRequirementFormOpen(false); setSelectedRequirement(record); }}
    />}
    {isSubmissionFormOpen && !demoMode && <SubmissionFormDialog
      initialRecord={selectedSubmission ?? undefined}
      onCancel={() => setIsSubmissionFormOpen(false)}
      onSave={(input) => saveSubmission(input, selectedSubmission ?? undefined)}
      onSaved={(record) => { setIsSubmissionFormOpen(false); setSelectedSubmission(record); }}
    />}
    {isH1BFormOpen && !demoMode && user.role === "admin" && <H1BFormDialog
      initialRecord={selectedH1B ?? undefined}
      userId={user.id ?? ""}
      onCancel={() => setIsH1BFormOpen(false)}
      onSave={(input) => saveH1B(input, selectedH1B ?? undefined)}
      onSaved={(record) => { setIsH1BFormOpen(false); setSelectedH1B(record); }}
    />}
    {isWorkflowFormOpen && !demoMode && <InterviewOfferFormDialog
      initialInterview={selectedInterview ?? undefined}
      initialOffer={selectedOffer ?? undefined}
      onCancel={() => setIsWorkflowFormOpen(false)}
      onSaveInterview={(input) => saveInterview(input, selectedInterview ?? undefined)}
      onSaveOffer={(input) => saveOffer(input, selectedOffer ?? undefined)}
      onSavedInterview={(record) => { setIsWorkflowFormOpen(false); setSelectedOffer(null); setSelectedInterview(record); }}
      onSavedOffer={(record) => { setIsWorkflowFormOpen(false); setSelectedInterview(null); setSelectedOffer(record); }}
    />}
    {isBenchHotlistFormOpen && !demoMode && <BenchHotlistFormDialog
      initialBench={selectedBench ?? undefined}
      initialHotlist={selectedHotlist ?? undefined}
      onCancel={() => setIsBenchHotlistFormOpen(false)}
      onSaveBench={(input) => saveBench(input, selectedBench ?? undefined)}
      onSaveHotlist={(input) => saveHotlist(input, selectedHotlist ?? undefined)}
      onSavedBench={(record) => { setIsBenchHotlistFormOpen(false); setSelectedHotlist(null); setSelectedBench(record); }}
      onSavedHotlist={(record) => { setIsBenchHotlistFormOpen(false); setSelectedBench(null); setSelectedHotlist(record); }}
    />}
    {selectedCompany && !isCompanyFormOpen && <CompanyRecordDrawer
      record={selectedCompany}
      onClose={() => setSelectedCompany(null)}
      onEdit={() => setIsCompanyFormOpen(true)}
    />}
    {selectedCandidate && !isCandidateFormOpen && <CandidateRecordDrawer
      record={selectedCandidate}
      onClose={() => setSelectedCandidate(null)}
      onEdit={() => setIsCandidateFormOpen(true)}
    />}
    {selectedRequirement && !isRequirementFormOpen && <RequirementRecordDrawer
      record={selectedRequirement}
      onClose={() => setSelectedRequirement(null)}
      onEdit={() => setIsRequirementFormOpen(true)}
    />}
    {selectedSubmission && !isSubmissionFormOpen && <SubmissionRecordDrawer
      record={selectedSubmission}
      onClose={() => setSelectedSubmission(null)}
      onEdit={() => setIsSubmissionFormOpen(true)}
    />}
    {selectedH1B && !isH1BFormOpen && user.role === "admin" && <H1BRecordDrawer
      record={selectedH1B}
      onClose={() => setSelectedH1B(null)}
      onEdit={() => setIsH1BFormOpen(true)}
    />}
    {selectedInterview && !isWorkflowFormOpen && <InterviewOfferRecordDrawer
      record={selectedInterview}
      kind="interview"
      onClose={() => setSelectedInterview(null)}
      onEdit={() => setIsWorkflowFormOpen(true)}
    />}
    {selectedOffer && !isWorkflowFormOpen && <InterviewOfferRecordDrawer
      record={selectedOffer}
      kind="offer"
      onClose={() => setSelectedOffer(null)}
      onEdit={() => setIsWorkflowFormOpen(true)}
      onStartPlacement={() => void startPlacement(selectedOffer)}
    />}
    {selectedPlacement && <PlacementRecordDrawer
      record={selectedPlacement}
      onClose={() => setSelectedPlacement(null)}
      onSave={savePlacement}
    />}
    {selectedBench && !isBenchHotlistFormOpen && <BenchHotlistRecordDrawer
      record={selectedBench}
      kind="bench"
      onClose={() => setSelectedBench(null)}
      onEdit={() => setIsBenchHotlistFormOpen(true)}
    />}
    {selectedHotlist && !isBenchHotlistFormOpen && <BenchHotlistRecordDrawer
      record={selectedHotlist}
      kind="hotlist"
      onClose={() => setSelectedHotlist(null)}
      onEdit={() => setIsBenchHotlistFormOpen(true)}
    />}
    {selectedRecord && <RecordDrawer
      row={selectedRecord}
      demoMode={demoMode}
      initialActivity={recordActivity[selectedRecord.id] ?? EMPTY_ACTIVITY}
      onSave={(changes) => updateRecord(selectedRecord, changes)}
      onClose={() => setSelectedRecord(null)}
    />}
  </div>;
}
