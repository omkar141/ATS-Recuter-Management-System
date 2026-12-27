import { NextResponse } from "next/server";
import { demoLoginEnabled, demoSessionCookieName } from "@/lib/demo-auth";

export async function POST() {
  if (!demoLoginEnabled()) {
    return NextResponse.json({ message: "Demo sign-in is disabled." }, { status: 404 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(demoSessionCookieName, "", {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
