import express from "express";
import { isPgUniqueViolation } from "../db/pg-adapter.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";

const MODULES = [
  "Clients & Vendors", "Candidates", "Requirements", "Submissions", "Interviews & Offers",
  "Bench", "Hotlists", "Placements", "H1B",
];
const ACTIONS = new Set(["view", "create", "edit", "delete", "manage"]);

function isAdmin(req) {
  return req.session?.user?.role === "admin";
}

function parseJson(value, fallback = {}) {
  if (typeof value !== "string") return value ?? fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}

function cleanPermissions(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const result = {};
  for (const [moduleName, actions] of Object.entries(raw)) {
    if (!MODULES.includes(moduleName) || !Array.isArray(actions) || actions.some((action) => !ACTIONS.has(action))) return null;
    result[moduleName] = [...new Set(actions)];
  }
  return result;
}

function throwIfDataError(error, fallback) {
  if (!error) return;
  const err = new Error(error.message || fallback);
  err.code = error.code;
  throw err;
}

async function getManagedAdmin() {
  const { createServerAdmin } = await import("@aws-amplifygen3/auth-js/server");
  return createServerAdmin({ baseUrl: `${process.env.AMPLIFY_BACKEND_URL.trim().replace(/\/+$/, "")}/auth` });
}

export function createAccessRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.get("/me", (req, res) => {
    return res.json({ roleKey: req.accessRoleKey ?? null, permissions: req.accessPermissions });
  });
  router.use((req, res, next) => isAdmin(req) ? next() : res.status(403).json({ message: "Only administrators can manage roles and user access." }));

  router.get("/roles", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: rows, error } = await client
        .from("ats_access_roles")
        .select("role_key, name, description, permissions, is_system")
        .order("is_system", { ascending: false })
        .order("name", { ascending: true });
      throwIfDataError(error, "Failed to load roles.");
      return res.json((rows ?? []).map((row) => ({ ...row, permissions: parseJson(row.permissions), is_system: Boolean(row.is_system) })));
    }
    const [rows] = await pool.execute("SELECT role_key, name, description, permissions, is_system FROM ats_access_roles ORDER BY is_system DESC, name");
    return res.json(rows.map((row) => ({ ...row, permissions: parseJson(row.permissions), is_system: Boolean(row.is_system) })));
  });

  router.post("/roles", async (req, res) => {
    const { roleKey, name, description = "", permissions = {} } = req.body ?? {};
    const key = typeof roleKey === "string" ? roleKey.trim().toLowerCase() : "";
    const normalizedName = typeof name === "string" ? name.trim() : "";
    const clean = cleanPermissions(permissions);
    if (!/^[a-z][a-z0-9_-]{1,47}$/.test(key) || !normalizedName || normalizedName.length > 100 || typeof description !== "string" || description.length > 500 || !clean) {
      return res.status(400).json({ message: "Enter a valid role name, key, description, and module permissions." });
    }
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { error } = await client
        .from("ats_access_roles")
        .insert({
          role_key: key,
          name: normalizedName,
          description: description.trim(),
          permissions: clean,
          is_system: false,
          updated_by: req.session.user.id,
        });
      if (isPgUniqueViolation(error)) return res.status(409).json({ message: "That role key already exists." });
      throwIfDataError(error, "Failed to create role.");
      return res.status(201).json({ role_key: key, name: normalizedName, description: description.trim(), permissions: clean, is_system: false });
    }
    try {
      await pool.execute("INSERT INTO ats_access_roles (role_key, name, description, permissions, updated_by) VALUES (?, ?, ?, ?, ?)", [key, normalizedName, description.trim(), JSON.stringify(clean), req.session.user.id]);
    } catch (error) {
      if (isPgUniqueViolation(error)) return res.status(409).json({ message: "That role key already exists." });
      throw error;
    }
    return res.status(201).json({ role_key: key, name: normalizedName, description: description.trim(), permissions: clean, is_system: false });
  });

  router.patch("/roles/:roleKey", async (req, res) => {
    const { name, description, permissions } = req.body ?? {};
    const clean = permissions === undefined ? undefined : cleanPermissions(permissions);
    if ((name !== undefined && (typeof name !== "string" || !name.trim() || name.trim().length > 100))
      || (description !== undefined && (typeof description !== "string" || description.length > 500))
      || (permissions !== undefined && !clean)) {
      return res.status(400).json({ message: "Enter a valid role name, description, and module permissions." });
    }
    const patch = { updated_by: req.session.user.id };
    if (name !== undefined) patch.name = name.trim();
    if (description !== undefined) patch.description = description.trim();
    if (clean !== undefined) patch.permissions = clean;
    if (Object.keys(patch).length === 1) {
      return res.status(400).json({ message: "Provide at least one role setting to update." });
    }
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing, error: findErr } = await client
        .from("ats_access_roles")
        .select("role_key")
        .eq("role_key", req.params.roleKey)
        .maybeSingle();
      throwIfDataError(findErr, "Failed to find role.");
      if (!existing) return res.status(404).json({ message: "Role not found." });
      const { error: updateErr } = await client
        .from("ats_access_roles")
        .update(patch)
        .eq("role_key", req.params.roleKey);
      throwIfDataError(updateErr, "Failed to update role.");
      return res.json({ ok: true });
    }
    const [rows] = await pool.execute("SELECT is_system FROM ats_access_roles WHERE role_key = ? LIMIT 1", [req.params.roleKey]);
    if (!rows.length) return res.status(404).json({ message: "Role not found." });
    const updates = [];
    const values = [];
    if (name !== undefined) { updates.push("name = ?"); values.push(name.trim()); }
    if (description !== undefined) { updates.push("description = ?"); values.push(description.trim()); }
    if (clean !== undefined) { updates.push("permissions = ?"); values.push(JSON.stringify(clean)); }
    updates.push("updated_by = ?"); values.push(req.session.user.id, req.params.roleKey);
    await pool.execute(`UPDATE ats_access_roles SET ${updates.join(", ")} WHERE role_key = ?`, values);
    return res.json({ ok: true });
  });

  router.delete("/roles/:roleKey", async (req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: roleRow, error: findErr } = await client
        .from("ats_access_roles")
        .select("role_key, is_system")
        .eq("role_key", req.params.roleKey)
        .maybeSingle();
      throwIfDataError(findErr, "Failed to find role.");
      if (!roleRow) return res.status(404).json({ message: "Role not found." });
      if (roleRow.is_system) return res.status(409).json({ message: "System roles cannot be deleted." });
      const { data: assigned } = await client
        .from("ats_user_access_roles")
        .select("user_id")
        .eq("role_key", req.params.roleKey)
        .limit(1);
      if (assigned && assigned.length > 0) {
        return res.status(409).json({ message: "Reassign users off this role before deleting it." });
      }
      const { error: delErr } = await client
        .from("ats_access_roles")
        .delete()
        .eq("role_key", req.params.roleKey);
      throwIfDataError(delErr, "Failed to delete role.");
      return res.status(204).end();
    }
    const [rows] = await pool.execute("SELECT is_system FROM ats_access_roles WHERE role_key = ? LIMIT 1", [req.params.roleKey]);
    if (!rows.length) return res.status(404).json({ message: "Role not found." });
    if (rows[0].is_system) return res.status(409).json({ message: "System roles cannot be deleted." });
    const [assigned] = await pool.execute("SELECT user_id FROM ats_user_access_roles WHERE role_key = ? LIMIT 1", [req.params.roleKey]);
    if (assigned.length) return res.status(409).json({ message: "Reassign users off this role before deleting it." });
    await pool.execute("DELETE FROM ats_access_roles WHERE role_key = ?", [req.params.roleKey]);
    return res.status(204).end();
  });

  router.get("/users", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const admin = await getManagedAdmin();
      const listed = await admin.listUsers({ limit: 1000, offset: 0 });
      const client = getAmplifyServiceClient();
      const [{ data: assignments }, { data: roles }] = await Promise.all([
        client.from("ats_user_access_roles").select("user_id, role_key"),
        client.from("ats_access_roles").select("role_key, name"),
      ]);
      const roleNameByKey = new Map((roles ?? []).map((r) => [r.role_key, r.name]));
      const roleKeyByUserId = new Map((assignments ?? []).map((a) => [a.user_id, a.role_key]));
      const users = (listed.data?.users ?? []).map((u) => {
        const assignedKey = roleKeyByUserId.get(u.id) ?? null;
        return {
          id: u.id,
          name: u.name ?? u.email ?? "User",
          email: u.email ?? "",
          system_role: u.role ?? "user",
          role_key: assignedKey,
          access_role: assignedKey ? (roleNameByKey.get(assignedKey) ?? assignedKey) : null,
        };
      });
      return res.json(users);
    }

    const [rows] = await pool.execute(
      "SELECT u.id, u.name, u.email, u.role AS system_role, a.role_key, r.name AS access_role FROM `user` u LEFT JOIN ats_user_access_roles a ON a.user_id = u.id LEFT JOIN ats_access_roles r ON r.role_key = a.role_key ORDER BY u.name, u.email",
    );
    return res.json(rows);
  });

  router.post("/users", async (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const roleKey = typeof req.body?.roleKey === "string" && req.body.roleKey.trim() ? req.body.roleKey.trim() : "recruiter";

    if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ message: "Enter a valid full name and work email address." });
    }
    if (password.length < 12 || password.length > 128) {
      return res.status(400).json({ message: "Password must be between 12 and 128 characters." });
    }

    if (!isAmplifyDataApiEnabled()) {
      return res.status(400).json({ message: "Use /admin/users to invite accounts in local self-hosted mode." });
    }

    const client = getAmplifyServiceClient();
    const { data: roleRow } = await client
      .from("ats_access_roles")
      .select("role_key, name")
      .eq("role_key", roleKey)
      .maybeSingle();
    if (!roleRow) return res.status(404).json({ message: "Selected access role was not found." });

    const systemRole = roleKey === "admin" || roleKey === "superadmin" ? "admin" : "user";
    const admin = await getManagedAdmin();
    const created = await admin.createUser({
      email,
      name,
      password,
      role: systemRole,
    });
    if (created.error || !created.data?.user?.id) {
      const msg = created.error?.message || "Could not create user account.";
      return res.status(created.error?.status === 400 ? 409 : 400).json({ message: msg });
    }

    const newUserId = created.data.user.id;
    const { error: assignErr } = await client
      .from("ats_user_access_roles")
      .upsert(
        {
          user_id: newUserId,
          role_key: roleKey,
          assigned_by: req.session.user.id,
          assigned_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
    throwIfDataError(assignErr, "User created, but failed to assign access role.");

    return res.status(201).json({
      id: newUserId,
      name,
      email,
      system_role: systemRole,
      role_key: roleKey,
      access_role: roleRow.name,
    });
  });

  router.put("/users/:userId/role", async (req, res) => {
    const roleKey = req.body?.roleKey;
    if (isAmplifyDataApiEnabled()) {
      const admin = await getManagedAdmin();
      const userRes = await admin.getUser({ id: req.params.userId });
      if (!userRes.data?.user?.id) return res.status(404).json({ message: "User not found." });

      const client = getAmplifyServiceClient();
      if (roleKey === null || roleKey === "") {
        const { error: delErr } = await client
          .from("ats_user_access_roles")
          .delete()
          .eq("user_id", req.params.userId);
        throwIfDataError(delErr, "Failed to clear user role.");
        return res.status(204).end();
      }
      if (typeof roleKey !== "string") return res.status(400).json({ message: "Choose a valid role." });
      const { data: roleRow } = await client
        .from("ats_access_roles")
        .select("role_key")
        .eq("role_key", roleKey)
        .maybeSingle();
      if (!roleRow) return res.status(404).json({ message: "Role not found." });

      const { error: upsertErr } = await client
        .from("ats_user_access_roles")
        .upsert(
          {
            user_id: req.params.userId,
            role_key: roleKey,
            assigned_by: req.session.user.id,
            assigned_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
      throwIfDataError(upsertErr, "Failed to assign user role.");
      return res.status(204).end();
    }

    const [users] = await pool.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [req.params.userId]);
    if (!users.length) return res.status(404).json({ message: "User not found." });
    if (roleKey === null || roleKey === "") {
      await pool.execute("DELETE FROM ats_user_access_roles WHERE user_id = ?", [req.params.userId]);
      return res.status(204).end();
    }
    if (typeof roleKey !== "string") return res.status(400).json({ message: "Choose a valid role." });
    const [roles] = await pool.execute("SELECT role_key FROM ats_access_roles WHERE role_key = ? LIMIT 1", [roleKey]);
    if (!roles.length) return res.status(404).json({ message: "Role not found." });
    await pool.execute(
      "INSERT INTO ats_user_access_roles (user_id, role_key, assigned_by) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET role_key = EXCLUDED.role_key, assigned_by = EXCLUDED.assigned_by, assigned_at = CURRENT_TIMESTAMP(3)",
      [req.params.userId, roleKey, req.session.user.id],
    );
    return res.status(204).end();
  });

  return router;
}
