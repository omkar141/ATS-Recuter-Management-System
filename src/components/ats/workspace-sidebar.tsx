"use client";

import { Building2 } from "lucide-react";
import { sections, type SectionId } from "@/lib/ats-data";
import { initials } from "@/lib/ats-format";
import { DEFAULT_BRANDING, type WorkspaceBranding } from "@/lib/workspace-branding";

const sidebarGroups = ["Workspace", "Talent & delivery", "Operations"];

export type WorkspaceUser = {
  id?: string;
  name: string;
  email: string;
  role: string;
  permissions?: Record<string, string[]> | null;
};

function canView(user: WorkspaceUser, section: SectionId) {
  if (!user.permissions || section === "Dashboard" || section === "My Work" || section === "Reports") return true;
  const actions = user.permissions[section] ?? [];
  return actions.includes("view") || actions.includes("manage");
}

export function WorkspaceSidebar({
  activeSection,
  user,
  branding = DEFAULT_BRANDING,
  isMobileNavOpen,
  onNavigate,
  onCloseMobileNav,
}: {
  activeSection: SectionId;
  user: WorkspaceUser;
  branding?: WorkspaceBranding;
  isMobileNavOpen: boolean;
  onNavigate: (section: SectionId) => void;
  onCloseMobileNav: () => void;
}) {
  return (
    <>
      {isMobileNavOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={onCloseMobileNav} />}
      <aside className={`sidebar ${isMobileNavOpen ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          {branding.logoUrl && /^https?:\/\//i.test(branding.logoUrl) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logoUrl} alt="" style={{ width: 27, height: 27, borderRadius: 8, objectFit: "cover" }} />
          ) : (
            <span className="brand-mark" style={{ background: "var(--indigo)" }}><span /><span /><span /></span>
          )}
          <span className="brand-name">{branding.brandName}{branding.brandSuffix ? <span>{branding.brandSuffix}</span> : null}</span>
        </div>
        <div className="workspace-switch"><span className="workspace-avatar"><Building2 size={16} /></span><span><strong>{branding.companyName}</strong><small>{branding.companyTagline}</small></span></div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {sidebarGroups.map((group) => <div className="nav-group" key={group}><span className="nav-group-label">{group}</span>
            {sections.filter((section) => section.group === group && (!["H1B", "Admin", "Form Builder", "Roles & Users", "Email Templates"].includes(section.id) || user.role === "admin") && canView(user, section.id)).map((section) => {
              const Icon = section.icon;
              return <button key={section.id} className={`nav-item ${activeSection === section.id ? "nav-active" : ""}`} style={activeSection === section.id ? { background: "var(--indigo)" } : undefined} onClick={() => onNavigate(section.id)} aria-current={activeSection === section.id ? "page" : undefined}>
                <Icon size={17} strokeWidth={activeSection === section.id ? 2.2 : 1.8} /><span>{section.id === "Admin" ? "Settings" : section.id}</span>
              </button>;
            })}
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user"><span className="user-avatar">{initials(user.name)}</span><span className="user-info"><strong>{user.name}</strong><small>{user.role === "admin" ? "Administrator" : "Recruiter"}</small></span></div>
        </div>
      </aside>
    </>
  );
}
