import { NextResponse } from "next/server";
import {
  createDemoSessionToken,
  demoCredentialsMatch,
  demoLoginEnabled,
  demoSessionCookieName,
} from "@/lib/demo-auth";

export async function POST(request: Request) {
  if (!demoLoginEnabled()) {
    return NextResponse.json({ message: "Demo sign-in is disabled." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Enter the demo email and password." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("email" in body) ||
    !("password" in body) ||
    !demoCredentialsMatch(body.email, body.password)
  ) {
    return NextResponse.json({ message: "The demo email or password is incorrect." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(demoSessionCookieName, createDemoSessionToken(), {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 4,
  });
  return response;
}
