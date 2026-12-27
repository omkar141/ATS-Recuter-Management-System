"use client";

import { useRef, useState } from "react";
import {
  ChevronRight,
} from "lucide-react";
import { CreateDialog } from "@/components/ats/create-dialog";
import { Dashboard } from "@/components/ats/dashboard";
import { ModulePage } from "@/components/ats/module-page";
import { RecordDrawer } from "@/components/ats/record-drawer";
import { WorkspaceSidebar, type WorkspaceUser } from "@/components/ats/workspace-sidebar";
import { WorkspaceTopbar } from "@/components/ats/workspace-topbar";
import { defaultRows, sections, type RecordRow, type SectionId } from "@/lib/ats-data";
import { createRecord as createRecordRequest, getRecords } from "@/lib/ats-api";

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
  const [records, setRecords] = useState<Partial<Record<SectionId, RecordRow[]>>>(demoMode ? defaultRows : {});
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [recordsError, setRecordsError] = useState("");
  const [saveError, setSaveError] = useState("");
  const recordRequestId = useRef(0);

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
    setActiveSection(section);
    setIsMobileNavOpen(false);
    setSearch("");
    if (section === "Dashboard") {
      recordRequestId.current++;
      setIsLoadingRecords(false);
    } else {
      loadRecords(section);
    }
  }

  function startCreate() {
    if (activeSection === "Dashboard") {
      setActiveSection("Candidates");
      loadRecords("Candidates");
    }
    setIsCreateOpen(true);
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
          ? <Dashboard onNavigate={navigate} userName={user.name} />
          : <ModulePage section={activeConfig} rows={records[activeSection] ?? []} search={search} onCreate={startCreate} onOpen={setSelectedRecord} isLoading={isLoadingRecords} error={recordsError} />}
        <footer className="app-footer"><span>{demoMode ? "Development demo · Changes are temporary" : "StaffFlow ATS · Workspace records are stored in MySQL"}</span><span>Need help? <button>Visit the help center</button></span></footer>
      </div>
    </main>
    {isCreateOpen && <CreateDialog section={activeSection} onClose={() => { setIsCreateOpen(false); setSaveError(""); }} onSave={saveRecord} error={saveError} demoMode={demoMode} />}
    {selectedRecord && <RecordDrawer row={selectedRecord} onClose={() => setSelectedRecord(null)} />}
  </div>;
}
