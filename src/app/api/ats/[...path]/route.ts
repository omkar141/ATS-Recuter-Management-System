import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { connection } from "next/server";
import { db } from "@/lib/database";
import { getServerSession } from "@/lib/server-session";
import { createAtsApp } from "../../../../../backend/create-app.js";

type ExpressApp = (req: IncomingMessage, res: ServerResponse) => void;

const globalForAts = globalThis as unknown as { __staffflowAtsApp?: ExpressApp };

function getAtsApp(): ExpressApp {
  if (!globalForAts.__staffflowAtsApp) {
    const authAdapter = {
      api: {
        getSession: async ({ headers }: { headers: Headers }) => getServerSession(headers),
      },
    };
    globalForAts.__staffflowAtsApp = createAtsApp({
      pool: db,
      auth: authAdapter,
      uploadDirectory: process.env.UPLOAD_DIR ?? "./backend/uploads",
    }) as ExpressApp;
  }
  return globalForAts.__staffflowAtsApp;
}

async function dispatchToExpress(request: Request): Promise<Response> {
  await connection();
  if (!process.env.AMPLIFY_BACKEND_URL && !process.env.DATABASE_URL && !process.env.PGHOST && !process.env.AMPLIFY_DATABASE_HOST) {
    return Response.json(
      { message: "DATABASE_URL is not configured for this deployment." },
      { status: 503 },
    );
  }

  return new Promise<Response>(async (resolve, reject) => {
    try {
      const url = new URL(request.url);
      // Normalize /backend-api/ats/* to /api/ats/* for the Express router mounts.
      const normalizedPath = url.pathname.replace(/^\/backend-api\/ats/, "/api/ats");
      const bodyBuffer = request.body && request.method !== "GET" && request.method !== "HEAD"
        ? Buffer.from(await request.arrayBuffer())
        : null;

      const socket = new Socket();
      const req = new IncomingMessage(socket);
      req.method = request.method;
      req.url = `${normalizedPath}${url.search}`;
      req.headers = {};
      request.headers.forEach((value, key) => {
        req.headers[key.toLowerCase()] = value;
      });
      if (bodyBuffer) {
        req.headers["content-length"] = String(bodyBuffer.length);
      }

      const res = new ServerResponse(req);
      const chunks: Buffer[] = [];
      const originalWrite = res.write.bind(res);
      const originalEnd = res.end.bind(res);

      res.write = ((chunk: unknown, ...rest: unknown[]) => {
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return (originalWrite as (...args: unknown[]) => boolean)(chunk, ...rest);
      }) as typeof res.write;

      res.end = ((chunk?: unknown, ...rest: unknown[]) => {
        if (chunk !== undefined && chunk !== null && typeof chunk !== "function") {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        const headers = new Headers();
        const rawHeaders = res.getHeaders();
        for (const [key, value] of Object.entries(rawHeaders)) {
          if (value === undefined) continue;
          if (Array.isArray(value)) {
            for (const item of value) headers.append(key, String(item));
          } else {
            headers.set(key, String(value));
          }
        }

        const status = res.statusCode || 200;
        const noBody = status === 204 || status === 304 || request.method === "HEAD";
        const body = noBody ? null : Buffer.concat(chunks);
        resolve(new Response(body, { status, headers }));
        return (originalEnd as (...args: unknown[]) => ServerResponse)(chunk, ...rest);
      }) as typeof res.end;

      getAtsApp()(req, res);

      if (bodyBuffer && bodyBuffer.length > 0) {
        req.push(bodyBuffer);
      }
      req.push(null);
    } catch (error) {
      reject(error);
    }
  });
}

export const GET = dispatchToExpress;
export const POST = dispatchToExpress;
export const PUT = dispatchToExpress;
export const PATCH = dispatchToExpress;
export const DELETE = dispatchToExpress;
