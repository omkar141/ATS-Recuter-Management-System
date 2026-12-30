import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { requireModuleAccess } from "../middleware/require-auth.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import { fetchParentRecordAmplify, logActivityAmplify, throwIfDataError } from "../lib/amplify-crud.js";

async function readPlacementAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: p, error } = await client.from("ats_placements").select("*").eq("record_id", id).maybeSingle();
  throwIfDataError(error, "Failed to load placement.");
  if (!p) return null;
  const parent = await fetchParentRecordAmplify(id);
  return placementFromRow({
    ...p,
    id: parent?.id ?? id,
    name: parent?.name ?? "",
    detail: parent?.detail ?? "",
    status: parent?.status ?? p.status ?? "Active",
    owner: parent?.owner ?? "",
    updated: parent?.updated_at ?? p.updated_at,
  });
}
import { isoDate, isoDateTime } from "../lib/date-values.js";

function placementFromRow(row) {
  if (!row) return row;
  return {
    ...row,
    start_date: isoDate(row.start_date),
    end_date: isoDate(row.end_date),
    updated: isoDateTime(row.updated),
  };
}

export async function createPlacementFromOffer({ connection, offerId, submissionId, offer, user }) {
  const [existing] = await connection.execute("SELECT record_id FROM ats_placements WHERE offer_id = ? LIMIT 1", [offerId]);
  if (existing.length) {
    const [rows] = await connection.execute("SELECT id, name, detail, status, owner, updated_at AS updated FROM ats_records WHERE id = ? LIMIT 1", [existing[0].record_id]);
    return rows[0];
  }
  const [links] = await connection.execute(
    `SELECT s.candidate_id, s.requirement_id, q.client_id, candidate.name AS candidate_name,
       requirement.name AS requirement_name, client.name AS client_name
     FROM ats_submissions s
     LEFT JOIN ats_requirements q ON q.record_id = s.requirement_id
     LEFT JOIN ats_records candidate ON candidate.id = s.candidate_id
     LEFT JOIN ats_records requirement ON requirement.id = s.requirement_id
     LEFT JOIN ats_records client ON client.id = q.client_id
     WHERE s.record_id = ? AND s.is_draft = FALSE LIMIT 1`,
    [submissionId],
  );
  if (!links.length || !links[0].candidate_id) throw new Error("The accepted offer must be linked to a saved candidate and submission.");
  if (!offer.start_date || offer.bill_rate == null) throw new Error("The accepted offer needs a start date and bill rate before a placement can start.");
  const link = links[0];
  const id = randomUUID();
  const name = `${link.candidate_name ?? "Candidate"} — ${link.requirement_name ?? "Placement"}`;
  const detail = [link.client_name, offer.work_location, offer.engagement_type].filter(Boolean).join(" · ");
  await connection.execute(
    "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, 'Placements', ?, ?, 'Active', ?, ?)",
    [id, name, detail, user.name, user.id],
  );
  await connection.execute(
    `INSERT INTO ats_placements
      (record_id, offer_id, submission_id, candidate_id, requirement_id, client_id, start_date, end_date,
       engagement_type, pay_rate, salary, bill_rate, work_location, work_mode, placement_fee_pct, guarantee_days)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, offerId, submissionId, link.candidate_id, link.requirement_id, link.client_id, offer.start_date,
      offer.end_date, offer.engagement_type, offer.pay_rate, offer.salary, offer.bill_rate,
      offer.work_location, offer.work_mode, offer.placement_fee_pct, offer.guarantee_days],
  );
  await insertRecordActivity(connection, {
    recordId: id, module: "Placements", action: "created", actorId: user.id, actorName: user.name,
    changes: { offer_id: { from: null, to: offerId }, status: { from: null, to: "Active" } },
  });
  const [rows] = await connection.execute(
    "SELECT id, name, detail, status, owner, updated_at AS updated FROM ats_records WHERE id = ? LIMIT 1",
    [id],
  );
  return rows[0];
}

export function createPlacementsRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Placements"));

  router.get("/", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const [{ data: placements, error: pErr }, { data: recs, error: rErr }] = await Promise.all([
        client.from("ats_placements").select("*").order("start_date", { ascending: false }).limit(500),
        client.from("ats_records").select("id, name, detail, status, owner, updated_at").eq("module", "Placements").limit(500),
      ]);
      throwIfDataError(pErr || rErr, "Failed to load placements.");
      const byId = new Map((recs ?? []).map((r) => [r.id, r]));
      return res.json((placements ?? []).map((p) => {
        const parent = byId.get(p.record_id);
        return placementFromRow({
          ...p, id: p.record_id, name: parent?.name ?? "", detail: parent?.detail ?? "",
          status: parent?.status ?? p.status, owner: parent?.owner ?? "", updated: parent?.updated_at ?? p.updated_at,
        });
      }));
    }
    const [rows] = await pool.execute(
      `SELECT r.id, r.name, r.detail, r.status, r.owner, r.updated_at AS updated,
       p.offer_id, p.submission_id, p.candidate_id, p.requirement_id, p.client_id,
       p.start_date, p.end_date, p.engagement_type, p.pay_rate, p.salary, p.bill_rate,
       p.work_location, p.work_mode, p.placement_fee_pct, p.guarantee_days, p.version
       FROM ats_placements p JOIN ats_records r ON r.id = p.record_id ORDER BY p.start_date DESC LIMIT 500`,
    );
    return res.json(rows.map(placementFromRow));
  });

  router.get("/:id", async (req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const rec = await readPlacementAmplify(req.params.id);
      return rec ? res.json(rec) : res.status(404).json({ message: "Placement not found." });
    }
    const [rows] = await pool.execute(
      `SELECT r.id, r.name, r.detail, r.status, r.owner, r.updated_at AS updated,
       p.offer_id, p.submission_id, p.candidate_id, p.requirement_id, p.client_id,
       p.start_date, p.end_date, p.engagement_type, p.pay_rate, p.salary, p.bill_rate,
       p.work_location, p.work_mode, p.placement_fee_pct, p.guarantee_days, p.version
       FROM ats_placements p JOIN ats_records r ON r.id = p.record_id WHERE p.record_id = ? LIMIT 1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ message: "Placement not found." });
    return res.json(placementFromRow(rows[0]));
  });

  router.patch("/:id", async (req, res) => {
    const statusValues = ["Active", "Completed", "Terminated", "On Hold"];
    if (!statusValues.includes(req.body?.status)) return res.status(400).json({ message: "Choose a valid placement status." });
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client.from("ats_placements").select("status, version").eq("record_id", req.params.id).maybeSingle();
      if (!existing) return res.status(404).json({ message: "Placement not found." });
      if (Number(req.body?.version) !== Number(existing.version)) return res.status(409).json({ message: "This placement changed since it was opened. Reload it before saving." });
      const { error: uErr } = await client.from("ats_placements").update({
        status: req.body.status, version: Number(existing.version) + 1,
      }).eq("record_id", req.params.id);
      throwIfDataError(uErr, "Failed to update placement.");
      await client.from("ats_records").update({ status: req.body.status }).eq("id", req.params.id);
      await logActivityAmplify({
        recordId: req.params.id, module: "Placements", action: "updated",
        actorId: req.session.user.id, actorName: req.session.user.name,
        changes: { status: { from: existing.status, to: req.body.status } },
      });
      return res.json(await readPlacementAmplify(req.params.id));
    }
    const changed = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute("SELECT status, version FROM ats_placements WHERE record_id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (!rows.length) return { missing: true };
      if (Number(req.body?.version) !== Number(rows[0].version)) return { conflict: true };
      await connection.execute(
        "UPDATE ats_placements SET status = ?, version = version + 1 WHERE record_id = ?",
        [req.body.status, req.params.id],
      );
      await connection.execute("UPDATE ats_records SET status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?", [req.body.status, req.params.id]);
      await insertRecordActivity(connection, {
        recordId: req.params.id, module: "Placements", action: "updated",
        actorId: req.session.user.id, actorName: req.session.user.name,
        changes: { status: { from: rows[0].status, to: req.body.status } },
      });
      return { updated: true };
    });
    if (changed.missing) return res.status(404).json({ message: "Placement not found." });
    if (changed.conflict) return res.status(409).json({ message: "This placement changed since it was opened. Reload it before saving." });
    const [rows] = await pool.execute(
      `SELECT r.id, r.name, r.detail, r.status, r.owner, r.updated_at AS updated,
       p.offer_id, p.submission_id, p.candidate_id, p.requirement_id, p.client_id, p.start_date, p.end_date,
       p.engagement_type, p.pay_rate, p.salary, p.bill_rate, p.work_location, p.work_mode, p.placement_fee_pct,
       p.guarantee_days, p.version FROM ats_placements p JOIN ats_records r ON r.id = p.record_id WHERE p.record_id = ? LIMIT 1`,
      [req.params.id],
    );
    return res.json(placementFromRow(rows[0]));
  });

  return router;
}
