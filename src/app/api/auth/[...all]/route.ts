import { toNextJsHandler } from "better-auth/next-js";
import { authConfigurationReady, emailConfigurationReady } from "@/lib/auth-config";
import { auth } from "@/lib/auth";

const authHandlers = toNextJsHandler(auth);

function configurationError() {
  return Response.json(
    { message: "Authentication services are not configured." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  if (!authConfigurationReady()) return configurationError();
  return authHandlers.GET(request);
}

export async function POST(request: Request) {
  if (!authConfigurationReady()) return configurationError();
  if (new URL(request.url).pathname.endsWith("/request-password-reset") && !(await emailConfigurationReady())) {
    return configurationError();
  }
  return authHandlers.POST(request);
}
