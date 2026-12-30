import { headers } from "next/headers";
import { connection } from "next/server";
import { authConfigurationReady } from "@/lib/auth-config";
import { db } from "@/lib/database";
import { getServerSession } from "@/lib/server-session";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../../../../backend/lib/amplify-data.js";

export type AttachedDocumentInfo = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  label?: string;
};

type FileMeta = {
  id?: string;
  name?: string;
  mimeType?: string;
  size?: number;
};

function normalizeFileMeta(raw: unknown, label?: string): AttachedDocumentInfo | null {
  if (!raw) return null;
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) as FileMeta; } catch { return null; } })()
    : (raw as FileMeta);
  if (!obj || typeof obj.id !== "string" || !obj.id.trim()) return null;
  return {
    id: obj.id.trim(),
    name: typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : "document",
    mimeType: typeof obj.mimeType === "string" && obj.mimeType ? obj.mimeType : "application/octet-stream",
    size: Number(obj.size ?? 0) || 0,
    ...(label ? { label } : {}),
  };
}

export async function GET(request: Request) {
  await connection();
  if (!authConfigurationReady()) {
    return Response.json({ message: "Authentication services are not configured." }, { status: 503 });
  }
  const session = await getServerSession(await headers());
  if (!session) return Response.json({ message: "Sign in to access documents." }, { status: 401 });

  const url = new URL(request.url);
  const moduleName = (url.searchParams.get("module") ?? "").trim();
  const recordId = (url.searchParams.get("recordId") ?? "").trim();
  const isAdmin = session.user.role === "admin";

  const recordDocuments: AttachedDocumentInfo[] = [];
  const workspaceDocuments: AttachedDocumentInfo[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (list: AttachedDocumentInfo[], item: AttachedDocumentInfo | null) => {
    if (!item || seenIds.has(item.id)) return;
    seenIds.add(item.id);
    list.push(item);
  };

  try {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();

      if (recordId && moduleName === "Candidates") {
        const [{ data: candidate }, { data: docs }] = await Promise.all([
          client.from("ats_candidates").select("resume_file").eq("id", recordId).maybeSingle(),
          client.from("ats_candidate_documents").select("type, file").eq("candidate_id", recordId).order("position", { ascending: true }),
        ]);
        pushUnique(recordDocuments, normalizeFileMeta(candidate?.resume_file, "Resume"));
        for (const doc of (docs ?? []) as Array<{ type?: string; file?: unknown }>) {
          pushUnique(recordDocuments, normalizeFileMeta(doc.file, doc.type || "Document"));
        }
      } else if (recordId && moduleName === "H1B" && isAdmin) {
        const { data: docs } = await client
          .from("ats_h1b_documents")
          .select("type, file")
          .eq("case_id", recordId)
          .order("position", { ascending: true });
        for (const doc of (docs ?? []) as Array<{ type?: string; file?: unknown }>) {
          pushUnique(recordDocuments, normalizeFileMeta(doc.file, doc.type || "H1B Document"));
        }
      }

      const { data: uploads } = await client
        .from("ats_uploads")
        .select("id, original_name, mime_type, file_size")
        .order("created_at", { ascending: false })
        .limit(25);
      for (const u of (uploads ?? []) as Array<{ id: string; original_name: string; mime_type: string; file_size: number }>) {
        pushUnique(workspaceDocuments, {
          id: u.id,
          name: u.original_name || "document",
          mimeType: u.mime_type || "application/octet-stream",
          size: Number(u.file_size ?? 0) || 0,
        });
      }
    } else {
      if (recordId && moduleName === "Candidates") {
        const [candRows] = await db.execute("SELECT resume_file FROM ats_candidates WHERE id = ? LIMIT 1", [recordId]);
        const first = (candRows as Array<{ resume_file?: unknown }>)[0];
        pushUnique(recordDocuments, normalizeFileMeta(first?.resume_file, "Resume"));

        const [docRows] = await db.execute(
          "SELECT type, file FROM ats_candidate_documents WHERE candidate_id = ? ORDER BY position ASC",
          [recordId],
        );
        for (const doc of docRows as Array<{ type?: string; file?: unknown }>) {
          pushUnique(recordDocuments, normalizeFileMeta(doc.file, doc.type || "Document"));
        }
      } else if (recordId && moduleName === "H1B" && isAdmin) {
        const [docRows] = await db.execute(
          "SELECT type, file FROM ats_h1b_documents WHERE case_id = ? ORDER BY position ASC",
          [recordId],
        );
        for (const doc of docRows as Array<{ type?: string; file?: unknown }>) {
          pushUnique(recordDocuments, normalizeFileMeta(doc.file, doc.type || "H1B Document"));
        }
      }

      const [uploads] = await db.execute(
        "SELECT id, original_name, mime_type, file_size FROM ats_uploads ORDER BY created_at DESC LIMIT 25",
      );
      for (const u of uploads as Array<{ id: string; original_name: string; mime_type: string; file_size: number }>) {
        pushUnique(workspaceDocuments, {
          id: u.id,
          name: u.original_name || "document",
          mimeType: u.mime_type || "application/octet-stream",
          size: Number(u.file_size ?? 0) || 0,
        });
      }
    }
  } catch {
    return Response.json({ recordDocuments: [], workspaceDocuments: [] });
  }

  return Response.json({ recordDocuments, workspaceDocuments });
}

