import express from "express";
import { FORM_MODULES, getDefaultFormConfig } from "../db/form-defaults.js";
import { loadFormConfig, normalizeFormConfig, validateFormConfigPayload } from "../lib/form-rules.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";

function isAdmin(req) {
  return req.session?.user?.role === "admin";
}

export function createFormConfigsRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);

  router.get("/", async (req, res) => {
    const configs = {};
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: rows } = await client
        .from("ats_form_configs")
        .select("module, config, version");
      const byModule = new Map((rows ?? []).map((row) => [row.module, row]));
      for (const moduleName of FORM_MODULES) {
        if (moduleName === "H1B" && !isAdmin(req)) continue;
        const stored = byModule.get(moduleName);
        if (stored) {
          const raw = typeof stored.config === "string" ? JSON.parse(stored.config) : stored.config;
          configs[moduleName] = normalizeFormConfig(moduleName, { ...raw, version: stored.version });
        } else {
          configs[moduleName] = getDefaultFormConfig(moduleName);
        }
      }
      return res.json(configs);
    }
    for (const moduleName of FORM_MODULES) {
      if (moduleName === "H1B" && !isAdmin(req)) continue;
      configs[moduleName] = await loadFormConfig(pool, moduleName);
    }
    return res.json(configs);
  });

  router.get("/:module", async (req, res) => {
    const moduleName = req.params.module;
    if (!FORM_MODULES.includes(moduleName)) {
      return res.status(404).json({ message: "Form module not found." });
    }
    if (moduleName === "H1B" && !isAdmin(req)) {
      return res.status(403).json({ message: "H1B form configuration is restricted to administrators." });
    }
    return res.json(await loadFormConfig(pool, moduleName));
  });

  router.put("/:module", async (req, res) => {
    if (!isAdmin(req)) {
      return res.status(403).json({ message: "Only administrators can customize module forms." });
    }
    const moduleName = req.params.module;
    if (!FORM_MODULES.includes(moduleName)) {
      return res.status(404).json({ message: "Form module not found." });
    }

    const validated = validateFormConfigPayload(moduleName, req.body);
    if (validated.error) {
      return res.status(400).json({ message: validated.error });
    }

    const payload = JSON.stringify({ fields: validated.fields, removedFields: validated.removedFields });
    await pool.execute(
      `INSERT INTO ats_form_configs (module, config, version, updated_by)
       VALUES (?, ?::jsonb, 1, ?)
       ON CONFLICT (module) DO UPDATE SET config = EXCLUDED.config, version = ats_form_configs.version + 1, updated_by = EXCLUDED.updated_by`,
      [moduleName, payload, req.session.user.id],
    );

    const [rows] = await pool.execute(
      "SELECT config, version FROM ats_form_configs WHERE module = ? LIMIT 1",
      [moduleName],
    );
    const saved = typeof rows[0].config === "string" ? JSON.parse(rows[0].config) : rows[0].config;
    return res.json(normalizeFormConfig(moduleName, { ...saved, version: rows[0].version }));
  });

  router.post("/:module/reset", async (req, res) => {
    if (!isAdmin(req)) {
      return res.status(403).json({ message: "Only administrators can reset module forms." });
    }
    const moduleName = req.params.module;
    if (!FORM_MODULES.includes(moduleName)) {
      return res.status(404).json({ message: "Form module not found." });
    }
    await pool.execute("DELETE FROM ats_form_configs WHERE module = ?", [moduleName]);
    return res.json(getDefaultFormConfig(moduleName));
  });

  return router;
}
