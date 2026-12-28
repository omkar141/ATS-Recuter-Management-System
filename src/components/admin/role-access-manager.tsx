"use client";

import { useEffect, useState } from "react";
import { Plus, Save, ShieldCheck, UserRoundCog } from "lucide-react";
import { assignUserAccessRole, createAccessRole, getAccessRoles, getAccessUsers, updateAccessRole, type AccessRole, type AccessUser } from "@/lib/ats-api";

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
  }

  useEffect(() => {
    let active = true;
    Promise.all([getAccessRoles(), getAccessUsers()]).then(([nextRoles, nextUsers]) => {
      if (!active) return;
      setRoles(nextRoles);
      setUsers(nextUsers);
      setSelectedKey(nextRoles[0]?.role_key ?? "");
      setDraft(nextRoles[0] ?? null);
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
      setNotice("Role and module permissions saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save role.");
    } finally { setBusy(false); }
  }

  async function createRole() {
    const roleKey = newKey.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
    if (!roleKey || !newName.trim()) { setError("Enter a role name and a short role key."); return; }
    const emptyPermissions = Object.fromEntries(MODULES.map((name) => [name, []]));
    setDraft({ role_key: roleKey, name: newName.trim(), description: newDescription.trim(), permissions: emptyPermissions, is_system: false });
    setSelectedKey(roleKey); setIsCreating(true); setError(""); setNotice("");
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

  return <section className="role-access-manager">
    <div className="role-access-intro"><span><ShieldCheck size={17} /></span><div><h2>Role-based access</h2><p>Create roles, choose what each role can do by module, then assign a role to each user.</p></div></div>
    {error && <p className="auth-form-error" role="alert">{error}</p>}
    {notice && <p className="company-form-success" role="status">{notice}</p>}
    <div className="role-access-layout">
      <section className="role-panel">
        <header><div><h3>Roles</h3><p>Role profiles are managed separately from user accounts.</p></div><button type="button" className="secondary-button" onClick={() => { setNewKey(""); setNewName(""); setNewDescription(""); setDraft(null); setIsCreating(true); setSelectedKey(""); setNotice(""); }}><Plus size={14} /> New role</button></header>
        {!isCreating && <div className="role-list">{roles.map((role) => <button key={role.role_key} type="button" className={selectedKey === role.role_key ? "active" : ""} onClick={() => chooseRole(role.role_key)}><strong>{role.name}</strong><small>{role.is_system ? "System role" : "Custom role"}</small></button>)}</div>}
        {isCreating && <div className="role-create-fields"><label>Role key<input value={newKey} onChange={(event) => setNewKey(event.target.value)} placeholder="e.g. sourcer" maxLength={48} /></label><label>Role name<input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. Talent sourcer" maxLength={100} /></label><label>Description<input value={newDescription} onChange={(event) => setNewDescription(event.target.value)} placeholder="What this role is for" maxLength={500} /></label><button type="button" className="primary-button" onClick={() => void createRole()}><Plus size={14} /> Configure permissions</button></div>}
      </section>
      <section className="role-panel role-permission-panel">
        <header><div><h3>{draft?.name ?? "Choose or create a role"}</h3><p>{draft?.description || "Set module access independently for each role."}</p></div>{draft && <button type="button" className="primary-button" disabled={busy} onClick={() => void saveRole()}><Save size={14} /> Save role</button>}</header>
        {draft && <div className="permission-matrix-wrap"><table className="permission-matrix"><thead><tr><th>Module</th>{ACTIONS.map((action) => <th key={action}>{action}</th>)}</tr></thead><tbody>{MODULES.map((moduleName) => <tr key={moduleName}><th scope="row">{moduleName}</th>{ACTIONS.map((action) => <td key={action}><input aria-label={`${draft.name} ${action} ${moduleName}`} type="checkbox" checked={(draft.permissions[moduleName] ?? []).includes(action)} onChange={() => togglePermission(moduleName, action)} /></td>)}</tr>)}</tbody></table></div>}
      </section>
    </div>
    <section className="role-panel role-user-panel"><header><div><h3><UserRoundCog size={16} /> Users</h3><p>Assign one access role per account. Admin accounts retain administrator access.</p></div><span>{users.length} accounts</span></header>
      <div className="role-user-list">{users.map((user) => <div key={user.id} className="role-user-row"><span className="role-user-name"><strong>{user.name}</strong><small>{user.email}{user.system_role === "admin" ? " · Admin account" : ""}</small></span>{user.system_role === "admin" ? <span className="admin-role-badge">Administrator</span> : <select aria-label={`Access role for ${user.name}`} value={user.role_key ?? ""} disabled={busy} onChange={(event) => void assign(user.id, event.target.value)}><option value="">No access role</option>{roles.map((role) => <option key={role.role_key} value={role.role_key}>{role.name}</option>)}</select>}</div>)}{users.length === 0 && <p className="company-empty-state">No workspace users found.</p>}</div>
    </section>
  </section>;
}
