import { sendConfiguredEmail } from "@/lib/smtp-settings";

type TransactionalEmail = { to: string; subject: string; text: string };

export function sendTransactionalEmail(message: TransactionalEmail) {
  return sendConfiguredEmail(message);
}
