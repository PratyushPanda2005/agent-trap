import { createClerkClient, verifyToken } from "@clerk/backend";
import { env } from "../config/env";

export type Role = "admin" | "reviewer";
export interface Person {
  email: string;
  /** Null for someone who signed up but was never given access. */
  role: Role | null;
}

/** How long a role change or removal can take to apply. */
const CACHE_MS = 30_000;
const people = new Map<string, { person: Person; until: number }>();

async function loadPerson(userId: string): Promise<Person> {
  const cached = people.get(userId);
  if (cached && cached.until > Date.now()) return cached.person;

  const user = await createClerkClient({ secretKey: env.CLERK_SECRET_KEY }).users.getUser(userId);
  const primary = user.primaryEmailAddress;
  const verified = primary?.verification?.status === "verified";
  const email = primary?.emailAddress.toLowerCase() ?? userId;
  // Public metadata can only be written with the secret key or in Clerk's dashboard.
  const granted = user.publicMetadata.role;
  const role: Role | null =
    user.banned || user.locked || !verified
      ? null
      : env.ADMIN_EMAILS.includes(email) || granted === "admin"
        ? "admin"
        : granted === "reviewer"
          ? "reviewer"
          : null;
  const person = { email, role };
  people.set(userId, { person, until: Date.now() + CACHE_MS });
  return person;
}

async function verifyUserId(token: string): Promise<string | null> {
  try {
    const claims = await verifyToken(token, {
      secretKey: env.CLERK_SECRET_KEY,
      authorizedParties: [new URL(env.FRONTEND_URL).origin],
    });
    return claims.sub;
  } catch {
    return null;
  }
}

/** Swappable in tests, which must not call Clerk. */
export const clerk = { verifyUserId, loadPerson };
