import "server-only";
import { cookies } from "next/headers";
import { createHash, timingSafeEqual } from "crypto";

export const COOKIE = "pr_session";

const token = () =>
  createHash("sha256")
    .update(`${process.env.APP_PASSWORD ?? ""}:${process.env.SESSION_SECRET || process.env.GITHUB_TOKEN || "dev"}`)
    .digest("hex");

/** Sin APP_PASSWORD configurada (desarrollo local) la web queda abierta. */
export const authEnabled = () => !!process.env.APP_PASSWORD;

export function checkPassword(pw: string) {
  const a = Buffer.from(String(pw));
  const b = Buffer.from(process.env.APP_PASSWORD ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

export const sessionValue = token;

export async function isAuthed() {
  if (!authEnabled()) return true;
  const c = (await cookies()).get(COOKIE)?.value;
  return !!c && c === token();
}
