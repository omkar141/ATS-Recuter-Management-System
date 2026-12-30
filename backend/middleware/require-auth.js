import { isPgMissingTable } from "../db/pg-adapter.js";

export function requireAuth(auth, pool) {
  return async function authenticateRequest(req, res, next) {
    const session = await auth.api.getSession({
      headers: new Headers(req.headers),
    });

    if (!session) {
      return res.status(401).json({ message: "Sign in to access this resource." });
    }

    req.session = session;
    req.accessRoleKey = session.user.role === "admin" ? "admin" : null;
    req.accessPermissions = session.user.role === "admin" ? null : {};
    if (session.user.role !== "admin" && pool) {
      try {
        const [rows] = await pool.execute(
          "SELECT r.role_key, r.permissions FROM ats_user_access_roles a JOIN ats_access_roles r ON r.role_key = a.role_key WHERE a.user_id = ? LIMIT 1",
          [session.user.id],
        );
        if (rows.length) {
          req.accessRoleKey = rows[0].role_key;
          if (rows[0].role_key === "admin" || rows[0].role_key === "superadmin") {
            req.accessPermissions = null;
            req.session.user.role = "admin";
          } else {
            req.accessPermissions = typeof rows[0].permissions === "string" ? JSON.parse(rows[0].permissions) : rows[0].permissions;
          }
        }
      } catch (error) {
        if (!isPgMissingTable(error)) return next(error);
      }
    }
    return next();
  };
}

export function requireModuleAccess(moduleName, actionForRequest = (req) => req.method === "GET" ? "view" : req.method === "POST" ? "create" : req.method === "DELETE" ? "delete" : "edit") {
  return (req, res, next) => {
    if (!req.accessPermissions || req.session?.user?.role === "admin") return next();
    const action = actionForRequest(req);
    const allowed = req.accessPermissions[moduleName] ?? [];
    if (allowed.includes("manage") || allowed.includes(action)) return next();
    return res.status(403).json({ message: `Your assigned role does not allow ${action} access to ${moduleName}.` });
  };
}
