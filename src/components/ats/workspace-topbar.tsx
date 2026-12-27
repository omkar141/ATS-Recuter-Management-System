"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  ChevronDown,
  Command,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
} from "lucide-react";
import { initials } from "@/lib/ats-format";
import type { SectionId } from "@/lib/ats-data";
import { authClient } from "@/lib/auth-client";
import type { WorkspaceUser } from "@/components/ats/workspace-sidebar";

export function WorkspaceTopbar({
  user,
  activeSection,
  demoMode,
  search,
  darkMode,
  onSearchChange,
  onCreate,
  onToggleTheme,
  onOpenMobileNav,
  onNavigate,
}: {
  user: WorkspaceUser;
  activeSection: SectionId;
  demoMode: boolean;
  search: string;
  darkMode: boolean;
  onSearchChange: (value: string) => void;
  onCreate: () => void;
  onToggleTheme: () => void;
  onOpenMobileNav: () => void;
  onNavigate: (section: SectionId) => void;
}) {
  const router = useRouter();
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut() {
    setIsSigningOut(true);
    setLogoutError("");
    try {
      if (demoMode) {
        const response = await fetch("/api/demo-auth/logout", { method: "POST" });
        if (!response.ok) throw new Error("Demo sign-out failed.");
      } else {
        const result = await authClient.signOut();
        if (result.error) {
          setLogoutError("We couldn’t sign you out. Please try again.");
          setIsSigningOut(false);
          return;
        }
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setLogoutError("We couldn’t sign you out. Please try again.");
      setIsSigningOut(false);
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-mobile"><button className="icon-button mobile-menu-button" onClick={onOpenMobileNav} aria-label="Open navigation"><Menu size={21} /></button><span className="brand-mark small-mark"><span /><span /><span /></span></div>
      {activeSection !== "Reports" && <label className="global-search"><Search size={17} /><input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search candidates, jobs, clients..." aria-label="Search records" /><kbd><Command size={11} /> K</kbd></label>}
      <div className="topbar-actions">{demoMode && <span className="environment-tag">Demo workspace</span>}{activeSection !== "Reports" && <button className="primary-button top-create" onClick={onCreate}><Plus size={17} /><span>Create</span></button>}{activeSection !== "Reports" && <span className="topbar-divider" />}
        <div className="popover-wrap"><button className={`icon-button topbar-icon ${isNotificationsOpen ? "selected" : ""}`} onClick={() => setIsNotificationsOpen(!isNotificationsOpen)} aria-label="Notifications"><Bell size={19} /><i className="notification-dot" /></button>
          {isNotificationsOpen && <div className="notification-popover"><div className="popover-heading"><strong>Notifications</strong><button className="text-button">Mark all read</button></div><div className="notification-entry"><span className="notification-marker" /><span><strong>New requirement assigned</strong><small>Senior Java Developer · 12 min ago</small></span></div><div className="notification-entry"><span className="notification-marker amber-marker" /><span><strong>Interview feedback due</strong><small>Sara Thompson · 1 hour ago</small></span></div><button className="popover-footer" onClick={() => { setIsNotificationsOpen(false); onNavigate("My Work"); }}>View all notifications <ArrowRight size={14} /></button></div>}
        </div>
        <button className="icon-button topbar-icon theme-toggle" onClick={onToggleTheme} aria-label={`Switch to ${darkMode ? "light" : "dark"} theme`}>{darkMode ? <Sun size={18} /> : <Moon size={18} />}</button>
        <div className="profile-wrap">
          <button className="topbar-profile" onClick={() => setIsProfileOpen(!isProfileOpen)} aria-expanded={isProfileOpen} aria-label="Open profile menu"><span className="user-avatar">{initials(user.name)}</span><ChevronDown size={14} /></button>
          {isProfileOpen && <div className="profile-popover"><strong>{user.name}</strong><small>{user.email}</small>{user.role === "admin" && <Link href="/admin/users" onClick={() => setIsProfileOpen(false)}>Manage users</Link>}{logoutError && <span className="auth-form-error" role="alert">{logoutError}</span>}<button disabled={isSigningOut} onClick={() => void signOut()}>{isSigningOut ? "Signing out…" : "Sign out"}</button></div>}
        </div>
      </div>
    </header>
  );
}
