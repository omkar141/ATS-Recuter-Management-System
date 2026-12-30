import express from "express";
import { isPgUniqueViolation } from "../db/pg-adapter.js";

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

export function createAccessRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.get("/me", (req, res) => {
    return res.json({ roleKey: req.accessRoleKey ?? null, permissions: req.accessPermissions });
  });
  router.use((req, res, next) => isAdmin(req) ? next() : res.status(403).json({ message: "Only administrators can manage roles and user access." }));

  router.get("/roles", async (_req, res) => {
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
    const [rows] = await pool.execute("SELECT is_system FROM ats_access_roles WHERE role_key = ? LIMIT 1", [req.params.roleKey]);
    if (!rows.length) return res.status(404).json({ message: "Role not found." });
    const updates = [];
    const values = [];
    if (name !== undefined) { updates.push("name = ?"); values.push(name.trim()); }
    if (description !== undefined) { updates.push("description = ?"); values.push(description.trim()); }
    if (clean !== undefined) { updates.push("permissions = ?"); values.push(JSON.stringify(clean)); }
    if (!updates.length) return res.status(400).json({ message: "Provide at least one role setting to update." });
    updates.push("updated_by = ?"); values.push(req.session.user.id, req.params.roleKey);
    await pool.execute(`UPDATE ats_access_roles SET ${updates.join(", ")} WHERE role_key = ?`, values);
    return res.json({ ok: true });
  });

  router.get("/users", async (_req, res) => {
    if (process.env.AMPLIFY_BACKEND_URL?.trim()) {
      const { createServerAdmin } = await import("@aws-amplifygen3/auth-js/server");
      const admin = createServerAdmin({ baseUrl: `${process.env.AMPLIFY_BACKEND_URL.trim().replace(/\/+$/, "")}/auth` });
      const listed = await admin.listUsers({ limit: 1000, offset: 0 });
      const [assignments] = await pool.execute(
        "SELECT a.user_id, a.role_key, r.name AS access_role FROM ats_user_access_roles a LEFT JOIN ats_access_roles r ON r.role_key = a.role_key",
      );
      const roleByUserId = new Map(assignments.map((row) => [row.user_id, row]));
      const users = (listed.data?.users ?? []).map((u) => {
        const assignment = roleByUserId.get(u.id);
        return {
          id: u.id,
          name: u.name ?? u.email ?? "User",
          email: u.email ?? "",
          system_role: u.role ?? "user",
          role_key: assignment?.role_key ?? null,
          access_role: assignment?.access_role ?? null,
        };
      });
      return res.json(users);
    }

    const [rows] = await pool.execute(
      "SELECT u.id, u.name, u.email, u.role AS system_role, a.role_key, r.name AS access_role FROM `user` u LEFT JOIN ats_user_access_roles a ON a.user_id = u.id LEFT JOIN ats_access_roles r ON r.role_key = a.role_key ORDER BY u.name, u.email",
    );
    return res.json(rows);
  });

  router.put("/users/:userId/role", async (req, res) => {
    const roleKey = req.body?.roleKey;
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
