import crypto from "crypto";
import { promisify } from "util";
import { cache } from "react";
import { cookies } from "next/headers";
import { getSql } from "@/lib/db";

/**
 * Job-seeker accounts (separate from the single-password /admin login in
 * lib/auth.ts). Passwords are hashed with scrypt; sessions are random tokens
 * kept in an httpOnly cookie, with only their SHA-256 stored in the database
 * so a leaked table can't be replayed as live logins.
 */

const scrypt = promisify(crypto.scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number
) => Promise<Buffer>;

export const SESSION_COOKIE = "tgs_session";
const SESSION_DAYS = 30;

export type User = { id: string; email: string };

let tablesReady: Promise<void> | undefined;

// The tables are created on first use so a fresh deploy works without a
// manual migration step; `npm run db:setup` creates them too.
function ensureTables(): Promise<void> {
  if (!tablesReady) {
    const sql = getSql();
    tablesReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS users (
          id            text PRIMARY KEY,
          email         text NOT NULL UNIQUE,
          password_hash text NOT NULL,
          created_at    timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash text PRIMARY KEY,
          user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at timestamptz NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS password_resets (
          token_hash text PRIMARY KEY,
          user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at timestamptz NOT NULL DEFAULT now(),
          expires_at timestamptz NOT NULL
        )
      `;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS roles text[] NOT NULL DEFAULT '{}'`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS locations text[] NOT NULL DEFAULT '{}'`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_alerts boolean NOT NULL DEFAULT false`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarded_at timestamptz`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS alerts_last_sent_at timestamptz`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS unsubscribe_token text`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS unsubscribed_at timestamptz`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub text`;
      await sql`ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL`;
      await sql`
        CREATE UNIQUE INDEX IF NOT EXISTS users_unsubscribe_token_idx
        ON users (unsubscribe_token)
      `;
      await sql`
        CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_idx
        ON users (google_sub)
        WHERE google_sub IS NOT NULL
      `;
    })().catch((err) => {
      tablesReady = undefined;
      throw err;
    });
  }
  return tablesReady;
}

/** Creates the account tables, including alert columns, on first use. */
export function ensureUserTables(): Promise<void> {
  return ensureTables();
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/** Returns null if an account with this email already exists. */
export async function createUser(email: string, password: string): Promise<User | null> {
  await ensureTables();
  const sql = getSql();
  const user: User = { id: crypto.randomUUID(), email: normalizeEmail(email) };
  const passwordHash = await hashPassword(password);

  const rows = await sql`
    INSERT INTO users (id, email, password_hash)
    VALUES (${user.id}, ${user.email}, ${passwordHash})
    ON CONFLICT (email) DO NOTHING
    RETURNING id
  `;
  return rows.length > 0 ? user : null;
}

export async function verifyUser(email: string, password: string): Promise<User | null> {
  await ensureTables();
  const sql = getSql();
  const rows = await sql<{ id: string; email: string; password_hash: string | null }[]>`
    SELECT id, email, password_hash FROM users WHERE email = ${normalizeEmail(email)} LIMIT 1
  `;
  const row = rows[0];
  if (!row?.password_hash || !(await verifyPassword(password, row.password_hash))) return null;
  return { id: row.id, email: row.email };
}

/**
 * Logs in the Google account, linking it to an existing email sign-up when
 * the addresses match. A brand-new email creates an account with no password.
 */
export async function findOrCreateGoogleUser(
  email: string,
  googleSub: string
): Promise<{ user: User; created: boolean }> {
  await ensureTables();
  const sql = getSql();
  const normalized = normalizeEmail(email);

  const bySub = await sql<User[]>`
    SELECT id, email FROM users WHERE google_sub = ${googleSub} LIMIT 1
  `;
  if (bySub[0]) return { user: bySub[0], created: false };

  const byEmail = await sql<{ id: string; email: string; google_sub: string | null }[]>`
    SELECT id, email, google_sub FROM users WHERE email = ${normalized} LIMIT 1
  `;
  if (byEmail[0]) {
    if (byEmail[0].google_sub && byEmail[0].google_sub !== googleSub) {
      throw new Error("That email is already linked to a different Google account.");
    }
    if (!byEmail[0].google_sub) {
      await sql`
        UPDATE users SET google_sub = ${googleSub}
        WHERE id = ${byEmail[0].id} AND google_sub IS NULL
      `;
    }
    return { user: { id: byEmail[0].id, email: byEmail[0].email }, created: false };
  }

  const id = crypto.randomUUID();
  const created = await sql<User[]>`
    INSERT INTO users (id, email, password_hash, google_sub)
    VALUES (${id}, ${normalized}, NULL, ${googleSub})
    ON CONFLICT (email) DO NOTHING
    RETURNING id, email
  `;
  if (created[0]) return { user: created[0], created: true };

  const again = await sql<User[]>`
    SELECT id, email FROM users WHERE email = ${normalized} LIMIT 1
  `;
  if (!again[0]) throw new Error("Could not create the Google account.");
  return { user: again[0], created: false };
}

export async function startSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  await ensureTables();
  const sql = getSql();
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await sql`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES (${hashToken(token)}, ${userId}, ${expiresAt})
  `;

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return { token, expiresAt };
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await ensureTables();
    await getSql()`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
  }
  store.delete(SESSION_COOKIE);
}

const RESET_MINUTES = 60;
const RESET_COOLDOWN_SECONDS = 60;

/**
 * Issues a single-use reset token for this email. Returns null when there's
 * no such account, or when a link was already sent in the last minute (so the
 * form can't be used to flood someone's inbox).
 */
export async function createPasswordReset(
  email: string
): Promise<{ email: string; token: string } | null> {
  await ensureTables();
  const sql = getSql();
  const users = await sql<{ id: string; email: string }[]>`
    SELECT id, email FROM users WHERE email = ${normalizeEmail(email)} LIMIT 1
  `;
  const user = users[0];
  if (!user) return null;

  const recent = await sql`
    SELECT 1 FROM password_resets
    WHERE user_id = ${user.id}
      AND created_at > now() - make_interval(secs => ${RESET_COOLDOWN_SECONDS})
    LIMIT 1
  `;
  if (recent.length > 0) return null;

  const token = crypto.randomBytes(32).toString("base64url");
  await sql.begin(async (tx) => {
    await tx`DELETE FROM password_resets WHERE user_id = ${user.id}`;
    await tx`
      INSERT INTO password_resets (token_hash, user_id, expires_at)
      VALUES (${hashToken(token)}, ${user.id}, now() + make_interval(mins => ${RESET_MINUTES}))
    `;
  });
  return { email: user.email, token };
}

export async function isPasswordResetValid(token: string): Promise<boolean> {
  if (!token) return false;
  await ensureTables();
  const rows = await getSql()`
    SELECT 1 FROM password_resets
    WHERE token_hash = ${hashToken(token)} AND expires_at > now()
    LIMIT 1
  `;
  return rows.length > 0;
}

/**
 * Uses up the token and sets the new password. Every existing session for the
 * account is ended, so anyone else logged in with the old password is kicked out.
 */
export async function resetPassword(token: string, newPassword: string): Promise<User | null> {
  if (!token) return null;
  await ensureTables();
  const passwordHash = await hashPassword(newPassword);

  return getSql().begin(async (tx) => {
    const used = await tx<{ user_id: string }[]>`
      DELETE FROM password_resets
      WHERE token_hash = ${hashToken(token)} AND expires_at > now()
      RETURNING user_id
    `;
    const userId = used[0]?.user_id;
    if (!userId) return null;

    const users = await tx<User[]>`
      UPDATE users SET password_hash = ${passwordHash}
      WHERE id = ${userId}
      RETURNING id, email
    `;
    await tx`DELETE FROM password_resets WHERE user_id = ${userId}`;
    await tx`DELETE FROM sessions WHERE user_id = ${userId}`;
    return users[0] ?? null;
  });
}

export type SignupRow = { email: string; createdAt: Date; inLastWeek: boolean };

export type OnboardingAnswer = {
  email: string;
  roles: string[];
  locations: string[];
  emailAlerts: boolean;
  onboardedAt: Date;
  unsubscribedAt: Date | null;
};

/** Removes a job-seeker account. Sessions and password resets go with it. Admin-only. */
export async function deleteUserByEmail(email: string): Promise<boolean> {
  await ensureTables();
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const rows = await getSql()`
    DELETE FROM users WHERE email = ${normalized} RETURNING 1
  `;
  return rows.length > 0;
}

/** Every job-seeker account, newest first. Admin-only — callers must check isAuthed(). */
export async function listSignups(): Promise<SignupRow[]> {
  await ensureTables();
  const rows = await getSql()<{ email: string; created_at: Date; in_last_week: boolean }[]>`
    SELECT email, created_at, created_at >= now() - interval '7 days' AS in_last_week
    FROM users
    ORDER BY created_at DESC
  `;
  return rows.map((row) => ({
    email: row.email,
    createdAt: row.created_at,
    inLastWeek: row.in_last_week,
  }));
}

/** Answers from people who finished onboarding, newest first. Admin-only. */
export async function listOnboardingAnswers(): Promise<OnboardingAnswer[]> {
  await ensureTables();
  const rows = await getSql()<
    {
      email: string;
      roles: string[] | null;
      locations: string[] | null;
      email_alerts: boolean;
      onboarded_at: Date;
      unsubscribed_at: Date | null;
    }[]
  >`
    SELECT email, roles, locations, email_alerts, onboarded_at, unsubscribed_at
    FROM users
    WHERE onboarded_at IS NOT NULL
    ORDER BY onboarded_at DESC
  `;
  return rows.map((row) => ({
    email: row.email,
    roles: row.roles ?? [],
    locations: row.locations ?? [],
    emailAlerts: row.email_alerts,
    onboardedAt: row.onboarded_at,
    unsubscribedAt: row.unsubscribed_at,
  }));
}

const UNSUBSCRIBE_TOKEN = /^[a-f0-9]{64}$/;

/** Stable secret for this person's unsubscribe link. Created once, on first preview. */
export async function ensureUnsubscribeToken(userId: string): Promise<string | null> {
  await ensureTables();
  const sql = getSql();
  const existing = await sql<{ unsubscribe_token: string | null }[]>`
    SELECT unsubscribe_token FROM users WHERE id = ${userId} LIMIT 1
  `;
  if (!existing[0]) return null;
  if (existing[0].unsubscribe_token) return existing[0].unsubscribe_token;

  const token = crypto.randomBytes(32).toString("hex");
  const rows = await sql<{ unsubscribe_token: string }[]>`
    UPDATE users
    SET unsubscribe_token = ${token}
    WHERE id = ${userId} AND unsubscribe_token IS NULL
    RETURNING unsubscribe_token
  `;
  if (rows[0]) return rows[0].unsubscribe_token;

  const again = await sql<{ unsubscribe_token: string | null }[]>`
    SELECT unsubscribe_token FROM users WHERE id = ${userId} LIMIT 1
  `;
  return again[0]?.unsubscribe_token ?? null;
}

/**
 * One click from the email. Turns alerts off and records when they left.
 * Returns false when the link does not match an account.
 */
export async function unsubscribeByToken(token: string): Promise<boolean> {
  if (!UNSUBSCRIBE_TOKEN.test(token)) return false;
  await ensureTables();
  const rows = await getSql()`
    UPDATE users
    SET email_alerts = false,
        unsubscribed_at = COALESCE(unsubscribed_at, now())
    WHERE unsubscribe_token = ${token}
    RETURNING id
  `;
  return rows.length > 0;
}

function cleanChoices(values: string[]) {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const value of values) {
    const trimmed = value.trim().slice(0, 80);
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key) || cleaned.length >= 20) continue;
    seen.add(key);
    cleaned.push(trimmed);
  }
  return cleaned;
}

export type JobAlertProfile = {
  emailAlerts: boolean;
  unsubscribed: boolean;
  onboarded: boolean;
  roles: string[];
  locations: string[];
};

/** Whether this account is on job alerts, and the roles and places they picked. */
export async function getJobAlertProfile(userId: string): Promise<JobAlertProfile | null> {
  await ensureTables();
  const rows = await getSql()<
    {
      email_alerts: boolean;
      unsubscribed_at: Date | null;
      onboarded_at: Date | null;
      roles: string[] | null;
      locations: string[] | null;
    }[]
  >`
    SELECT email_alerts, unsubscribed_at, onboarded_at, roles, locations
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    emailAlerts: row.email_alerts,
    unsubscribed: row.unsubscribed_at != null,
    onboarded: row.onboarded_at != null,
    roles: row.roles ?? [],
    locations: row.locations ?? [],
  };
}

export async function hasCompletedOnboarding(userId: string): Promise<boolean> {
  await ensureTables();
  const rows = await getSql()<{ onboarded_at: Date | null }[]>`
    SELECT onboarded_at FROM users WHERE id = ${userId} LIMIT 1
  `;
  return Boolean(rows[0]?.onboarded_at);
}

export async function saveUserOnboarding(
  userId: string,
  input: { roles: string[]; locations: string[]; emailAlerts: boolean }
): Promise<void> {
  await ensureTables();
  const roles = cleanChoices(input.roles);
  const locations = cleanChoices(input.locations);
  const alertsOn = input.emailAlerts === true;
  await getSql()`
    UPDATE users
    SET roles = ${roles},
        locations = ${locations},
        email_alerts = ${alertsOn},
        onboarded_at = COALESCE(onboarded_at, now()),
        unsubscribed_at = CASE WHEN ${alertsOn} THEN NULL ELSE unsubscribed_at END
    WHERE id = ${userId}
  `;
}

export async function hasSessionCookie(): Promise<boolean> {
  const store = await cookies();
  return Boolean(store.get(SESSION_COOKIE)?.value);
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  await ensureTables();
  const rows = await getSql()<User[]>`
    SELECT u.id, u.email
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > now()
    LIMIT 1
  `;
  return rows[0] ?? null;
});
