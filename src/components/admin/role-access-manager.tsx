"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Save, ShieldCheck, Trash2, UserPlus, UserRoundCog } from "lucide-react";
import {
  assignUserAccessRole,
  createAccessRole,
  createAccessUser,
  deleteAccessRole,
  getAccessRoles,
  getAccessUsers,
  updateAccessRole,
  type AccessRole,
  type AccessUser,
} from "@/lib/ats-api";

const MODULES = ["Clients & Vendors", "Candidates", "Requirements", "Submissions", "Interviews & Offers", "Bench", "Hotlists", "Placements", "H1B"];
const ACTIONS = ["view", "create", "edit", "delete", "manage"];

export function RoleAccessManager() {
  const [roles, setRoles] = useState<AccessRole[]>([]);
  const [users, setUsers] = useState<AccessUser[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [draft, setDraft] = useState<AccessRole | null>(null);
  const [newKey, setNewKey] = useState("");
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [userRoleKey, setUserRoleKey] = useState("recruiter");
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [userSearch, setUserSearch] = useState("");

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function reload(preferredKey?: string) {
    const [nextRoles, nextUsers] = await Promise.all([getAccessRoles(), getAccessUsers()]);
    setRoles(nextRoles);
    setUsers(nextUsers);
    const wantedKey = preferredKey ?? selectedKey;
    const nextKey = nextRoles.some((role) => role.role_key === wantedKey) ? wantedKey : nextRoles[0]?.role_key ?? "";
    setSelectedKey(nextKey);
    setDraft(nextRoles.find((role) => role.role_key === nextKey) ?? null);
    if (!nextRoles.some((r) => r.role_key === userRoleKey) && nextRoles[0]) {
      setUserRoleKey(nextRoles[0].role_key);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([getAccessRoles(), getAccessUsers()]).then(([nextRoles, nextUsers]) => {
      if (!active) return;
      setRoles(nextRoles);
      setUsers(nextUsers);
      setSelectedKey(nextRoles[0]?.role_key ?? "");
      setDraft(nextRoles[0] ?? null);
      if (nextRoles.some((r) => r.role_key === "recruiter")) {
        setUserRoleKey("recruiter");
      } else if (nextRoles[0]) {
        setUserRoleKey(nextRoles[0].role_key);
      }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load roles and users.");
    });
    return () => { active = false; };
  }, []);

  function chooseRole(roleKey: string) {
    setSelectedKey(roleKey);
    setDraft(roles.find((role) => role.role_key === roleKey) ?? null);
    setIsCreating(false);
    setError("");
    setNotice("");
  }

  function togglePermission(moduleName: string, action: string) {
    if (!draft) return;
    const current = draft.permissions[moduleName] ?? [];
    const next = current.includes(action) ? current.filter((item) => item !== action) : [...current, action];
    setDraft({ ...draft, permissions: { ...draft.permissions, [moduleName]: next } });
  }

  function setAllPermissions(grantAll: boolean) {
    if (!draft) return;
    const permissions = Object.fromEntries(MODULES.map((m) => [m, grantAll ? [...ACTIONS] : []]));
    setDraft({ ...draft, permissions });
  }

  async function saveRole() {
    if (!draft) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (isCreating) {
        const created = await createAccessRole(draft);
        await reload(created.role_key);
      } else {
        await updateAccessRole(draft.role_key, { name: draft.name, description: draft.description, permissions: draft.permissions });
        await reload(draft.role_key);
      }
      setIsCreating(false);
      setNotice("Role and module permissions saved to the database.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save role.");
    } finally { setBusy(false); }
  }

  async function removeRole() {
    if (!draft || draft.is_system || isCreating) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await deleteAccessRole(draft.role_key);
      await reload();
      setNotice(`Role "${draft.name}" deleted.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete role.");
    } finally { setBusy(false); }
  }

  function createRoleDraft() {
    const roleKey = newKey.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
    if (!roleKey || !newName.trim()) { setError("Enter a role name and a short role key."); return; }
    const emptyPermissions = Object.fromEntries(MODULES.map((name) => [name, []]));
    setDraft({ role_key: roleKey, name: newName.trim(), description: newDescription.trim(), permissions: emptyPermissions, is_system: false });
    setSelectedKey(roleKey); setIsCreating(true); setError(""); setNotice("");
  }

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const created = await createAccessUser({
        name: userName.trim(),
        email: userEmail.trim().toLowerCase(),
        password: userPassword,
        roleKey: userRoleKey,
      });
      setUserName("");
      setUserEmail("");
      setUserPassword("");
      setShowCreateUser(false);
      await reload();
      setNotice(`Account created for ${created.email} with role "${created.access_role ?? userRoleKey}".`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create user account.");
    } finally { setBusy(false); }
  }

  async function assign(userId: string, roleKey: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      await assignUserAccessRole(userId, roleKey || null);
      await reload();
      setNotice("User access assignment updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not assign this role.");
    } finally { setBusy(false); }
  }

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.access_role ?? "").toLowerCase().includes(q);
  });

  return <section className="role-access-manager">
    <div className="role-access-intro"><span><ShieldCheck size={17} /></span><div><h2>Roles, permissions &amp; users</h2><p>Create custom roles, configure per-module permissions, add workspace users, and assign roles in one place.</p></div></div>
    {error && <p className="auth-form-error" role="alert">{error}</p>}
    {notice && <p className="company-form-success" role="status">{notice}</p>}
    <div className="role-access-layout">
      <section className="role-panel">
        <header><div><h3>Roles ({roles.length})</h3><p>Manage access profiles separately from users.</p></div><button type="button" className="secondary-button" onClick={() => { setNewKey(""); setNewName(""); setNewDescription(""); setDraft(null); setIsCreating(true); setSelectedKey(""); setNotice(""); }}><Plus size={14} /> New role</button></header>
        {!isCreating && <div className="role-list">{roles.map((role) => <button key={role.role_key} type="button" className={selectedKey === role.role_key ? "active" : ""} onClick={() => chooseRole(role.role_key)}><strong>{role.name}</strong><small>{role.is_system ? "System role" : "Custom role"}</small></button>)}</div>}
        {isCreating && <div className="role-create-fields"><label>Role key<input value={newKey} onChange={(event) => setNewKey(event.target.value)} placeholder="e.g. sourcer" maxLength={48} /></label><label>Role name<input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. Talent sourcer" maxLength={100} /></label><label>Description<input value={newDescription} onChange={(event) => setNewDescription(event.target.value)} placeholder="What this role is for" maxLength={500} /></label><div style={{ display: "flex", gap: 8 }}><button type="button" className="primary-button" onClick={() => createRoleDraft()}><Plus size={14} /> Configure permissions</button><button type="button" className="secondary-button" onClick={() => { setIsCreating(false); if (roles[0]) chooseRole(roles[0].role_key); }}>Cancel</button></div></div>}
      </section>
      <section className="role-panel role-permission-panel">
        <header>
          <div><h3>{draft?.name ?? "Choose or create a role"}</h3><p>{draft?.description || "Set module access independently for each role."}</p></div>
          {draft && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => setAllPermissions(true)}>Select all</button>
            <button type="button" className="secondary-button" disabled={busy} onClick={() => setAllPermissions(false)}>Clear</button>
            {!draft.is_system && !isCreating && <button type="button" className="secondary-button" disabled={busy} onClick={() => void removeRole()}><Trash2 size={14} /> Delete</button>}
            <button type="button" className="primary-button" disabled={busy} onClick={() => void saveRole()}><Save size={14} /> Save role</button>
          </div>}
        </header>
        {draft && <div className="permission-matrix-wrap"><table className="permission-matrix"><thead><tr><th>Module</th>{ACTIONS.map((action) => <th key={action}>{action}</th>)}</tr></thead><tbody>{MODULES.map((moduleName) => <tr key={moduleName}><th scope="row">{moduleName}</th>{ACTIONS.map((action) => <td key={action}><input aria-label={`${draft.name} ${action} ${moduleName}`} type="checkbox" checked={(draft.permissions[moduleName] ?? []).includes(action)} onChange={() => togglePermission(moduleName, action)} /></td>)}</tr>)}</tbody></table></div>}
      </section>
    </div>
    <section className="role-panel role-user-panel">
      <header>
        <div><h3><UserRoundCog size={16} /> Workspace users</h3><p>Create accounts and assign one access role per account. Admin accounts retain full access.</p></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input type="search" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search users…" style={{ minWidth: 180 }} />
          <button type="button" className="primary-button" disabled={busy} onClick={() => setShowCreateUser((v) => !v)}><UserPlus size={14} /> {showCreateUser ? "Close" : "Add user"}</button>
        </div>
      </header>
      {showCreateUser && (
        <form className="company-form-grid" onSubmit={(e) => void handleCreateUser(e)} style={{ marginBottom: 16, paddingBottom: 16, borderBottom: "1px solid var(--border, #e5e7eb)" }}>
          <label className="company-form-field"><span>Full name <b>*</b></span><input required minLength={2} maxLength={100} value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="Priya Nair" /></label>
          <label className="company-form-field"><span>Work email <b>*</b></span><input required type="email" maxLength={254} value={userEmail} onChange={(e) => setUserEmail(e.target.value)} placeholder="priya@company.com" /></label>
          <label className="company-form-field"><span>Temporary password (12+ chars) <b>*</b></span><input required type="password" minLength={12} maxLength={128} value={userPassword} onChange={(e) => setUserPassword(e.target.value)} placeholder="At least 12 characters" /></label>
          <label className="company-form-field"><span>Access role <b>*</b></span><select value={userRoleKey} onChange={(e) => setUserRoleKey(e.target.value)}>{roles.map((r) => <option key={r.role_key} value={r.role_key}>{r.name}</option>)}</select></label>
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8 }}>
            <button type="submit" className="primary-button" disabled={busy}><UserPlus size={14} /> {busy ? "Creating…" : "Create user account"}</button>
            <button type="button" className="secondary-button" onClick={() => setShowCreateUser(false)}>Cancel</button>
          </div>
        </form>
      )}
      <div className="role-user-list">{filteredUsers.map((user) => <div key={user.id} className="role-user-row"><span className="role-user-name"><strong>{user.name}</strong><small>{user.email}{user.system_role === "admin" ? " · Admin account" : ""}</small></span><select aria-label={`Access role for ${user.name}`} value={user.role_key ?? ""} disabled={busy} onChange={(event) => void assign(user.id, event.target.value)}><option value="">No access role</option>{roles.map((role) => <option key={role.role_key} value={role.role_key}>{role.name}</option>)}</select></div>)}{filteredUsers.length === 0 && <p className="company-empty-state">No workspace users match your search.</p>}</div>
    </section>
  </section>;
}
