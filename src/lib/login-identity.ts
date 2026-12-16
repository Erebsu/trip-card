import { z } from "zod";

/**
 * Accounts can sign up with just a username. Supabase Auth still needs an
 * email, so those accounts get a placeholder under the reserved `.invalid`
 * TLD (RFC 2606): it can never be a real mailbox, so no mail is ever sent.
 */
export const PLACEHOLDER_EMAIL_DOMAIN = "users.tripcard.invalid";

export const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_RE, "用户名为 3–30 位小写字母、数字或下划线");

/**
 * Random, not derived from the username: usernames can be changed later, and
 * a freed-up name must stay registrable by someone else.
 */
export function placeholderEmail(): string {
  return `u-${crypto.randomUUID()}@${PLACEHOLDER_EMAIL_DOMAIN}`;
}

export function isPlaceholderEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`));
}

/** What the person typed into "用户名或邮箱". */
export type LoginIdentifier = { kind: "email"; email: string } | { kind: "username"; username: string };

export function parseLoginIdentifier(raw: unknown): LoginIdentifier | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  if (value.includes("@")) {
    const email = z.string().email().max(254).safeParse(value);
    return email.success ? { kind: "email", email: email.data } : null;
  }
  return USERNAME_RE.test(value) ? { kind: "username", username: value } : null;
}
