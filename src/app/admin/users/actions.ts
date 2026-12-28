"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { authConfigurationReady, emailConfigurationReady } from "@/lib/auth-config";

export type InviteUserState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function inviteUserAction(
  _previousState: InviteUserState,
  formData: FormData,
): Promise<InviteUserState> {
  if (!authConfigurationReady()) {
    return { status: "error", message: "Authentication services are not configured." };
  }

  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session || session.user.role !== "admin") {
    return { status: "error", message: "Only administrators can invite users." };
  }
  if (!(await emailConfigurationReady())) {
    return { status: "error", message: "Configure the outgoing email service before inviting users." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { status: "error", message: "Enter a valid name and work email address." };
  }

  try {
    await auth.api.createUser({
      body: {
        email,
        name,
        password: randomBytes(32).toString("base64url"),
        role: "user",
      },
      headers: requestHeaders,
    });

    await auth.api.requestPasswordReset({
      body: {
        email,
        redirectTo: `${process.env.BETTER_AUTH_URL}/reset-password`,
      },
      headers: requestHeaders,
    });

    revalidatePath("/admin/users");
    return { status: "success", message: `Account created for ${email}. A secure setup link has been requested.` };
  } catch (error) {
    console.error("StaffFlow account invitation failed.", error instanceof Error ? error.name : "UnknownError");
    return { status: "error", message: "Could not create the account or request its setup email. Check the email address and server configuration." };
  }
}
