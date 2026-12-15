/**
 * One-time (and re-runnable) database setup for the job board.
 *
 *   npm run db:setup
 *
 * What it does:
 *  1. Reads DATABASE_URL from your environment or from .env.local / .env.
 *  2. Creates the `jobs` table if it doesn't already exist.
 *  3. Loads every posting from data/jobs.json into the table (upsert by id),
 *     so your existing postings are there the first time you deploy.
 *
 * It's safe to run more than once. Upsert means re-running updates rows that
 * already exist and inserts new ones — it never creates duplicates. It does
 * NOT delete rows that are missing from jobs.json (once you're editing through
 * /admin, the database is the source of truth, not the file).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

// --- tiny .env loader (so this standalone script sees DATABASE_URL like Next does)
function loadEnvFile(file) {
  const full = path.join(projectRoot, file);
  if (!fs.existsSync(full)) return;
  for (const rawLine of fs.readFileSync(full, "utf-8").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error(
    "\n✖ DATABASE_URL is not set.\n\n" +
      "  Create a free Postgres database (Neon or Supabase), copy its connection\n" +
      "  string, and put it in a file named .env.local in the project root:\n\n" +
      "      DATABASE_URL=postgres://user:password@host/dbname?sslmode=require\n\n" +
      "  Then run `npm run db:setup` again.\n"
  );
  process.exit(1);
}

const sql = postgres(connectionString, { prepare: false });

async function main() {
  await sql`
    CREATE TABLE IF NOT EXISTS jobs (
      id            text PRIMARY KEY,
      role          text NOT NULL,
      venue         text NOT NULL,
      city          text NOT NULL,
      country       text NOT NULL DEFAULT '',
      description   text NOT NULL DEFAULT '',
      apply_method  text NOT NULL DEFAULT 'instagram',
      apply_contact text NOT NULL DEFAULT '',
      instagram_url text NOT NULL DEFAULT '',
      status        text NOT NULL DEFAULT 'open',
      posted_at     text NOT NULL
    )
  `;
  await sql`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS admin_date text`;
  await sql`
    UPDATE jobs
    SET admin_date = posted_at
    WHERE admin_date IS NULL OR btrim(admin_date) = ''
  `;
  console.log("✔ Table `jobs` is ready.");

  // Keep in sync with ensureTables() in lib/users.ts.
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
  await sql`
    CREATE TABLE IF NOT EXISTS alert_sent_jobs (
      user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      job_id text NOT NULL,
      sent_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, job_id)
    )
  `;
  console.log("✔ Tables `users`, `sessions` and `password_resets` are ready.");

  // Keep in sync with ensureTable() in lib/instagram-schedule.ts.
  await sql`
    CREATE TABLE IF NOT EXISTS instagram_posts (
      id text PRIMARY KEY,
      post_date text NOT NULL,
      caption text NOT NULL DEFAULT '',
      status text NOT NULL DEFAULT 'pending',
      image_bytes bytea,
      image_type text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await sql`ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS sort_order integer`;
  await sql`
    WITH ranked AS (
      SELECT id, (row_number() OVER (ORDER BY post_date DESC, created_at DESC))::int - 1 AS n
      FROM instagram_posts
      WHERE sort_order IS NULL
    )
    UPDATE instagram_posts AS posts
    SET sort_order = ranked.n
    FROM ranked
    WHERE posts.id = ranked.id
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS instagram_posts_order_idx
    ON instagram_posts (sort_order, created_at)
  `;
  console.log("✔ Table `instagram_posts` is ready.");

  // Keep in sync with ensureTable() in lib/job-requests.ts.
  await sql`
    CREATE TABLE IF NOT EXISTS job_requests (
      id text PRIMARY KEY,
      email text NOT NULL,
      business text NOT NULL,
      role text NOT NULL,
      city text NOT NULL,
      pay text NOT NULL DEFAULT '',
      description text NOT NULL,
      about text NOT NULL,
      apply text NOT NULL,
      notes text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await sql`
    ALTER TABLE job_requests
    ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT ''
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS job_requests_created_idx
    ON job_requests (created_at DESC)
  `;
  console.log("✔ Table `job_requests` is ready.");

  // Keep in sync with ensureTable() in lib/email-businesses.ts.
  await sql`
    CREATE TABLE IF NOT EXISTS email_businesses (
      id text PRIMARY KEY,
      business text NOT NULL,
      city text NOT NULL DEFAULT '',
      email text NOT NULL,
      status text NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS email_businesses_created_idx
    ON email_businesses (created_at DESC)
  `;
  console.log("✔ Table `email_businesses` is ready.");

  // Keep in sync with ensureTable() in lib/alert-schedule.ts.
  await sql`
    CREATE TABLE IF NOT EXISTS alert_sent_days (
      day date PRIMARY KEY,
      sent boolean NOT NULL DEFAULT true,
      note text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await sql`ALTER TABLE alert_sent_days ADD COLUMN IF NOT EXISTS sent boolean NOT NULL DEFAULT true`;
  await sql`ALTER TABLE alert_sent_days ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT ''`;
  console.log("✔ Table `alert_sent_days` is ready.");

  // Keep in sync with ensureTable() in lib/comment-calendar.ts.
  await sql`
    CREATE TABLE IF NOT EXISTS comment_calendar_days (
      day date PRIMARY KEY,
      sent boolean NOT NULL DEFAULT true,
      note text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await sql`ALTER TABLE comment_calendar_days ADD COLUMN IF NOT EXISTS sent boolean NOT NULL DEFAULT true`;
  await sql`ALTER TABLE comment_calendar_days ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT ''`;
  console.log("✔ Table `comment_calendar_days` is ready.");

  // Keep in sync with ensureReviewTables() in lib/cv-reviews.ts.
  // Privacy note: cv_bytes and review_images.image_bytes are private (admin-only)
  // and purged 30 days after status becomes 'sent'.
  await sql`
    CREATE TABLE IF NOT EXISTS reviews (
      id                 text PRIMARY KEY,
      name               text NOT NULL,
      email              text NOT NULL,
      role_wanted        text NOT NULL,
      location           text NOT NULL,
      instagram_handle   text NOT NULL DEFAULT '',
      no_instagram       boolean NOT NULL DEFAULT false,
      tier               text NOT NULL DEFAULT 'full',
      question           text NOT NULL DEFAULT '',
      status             text NOT NULL DEFAULT 'new',
      cv_filename        text,
      cv_mime            text,
      cv_size            integer,
      cv_bytes           bytea,
      rating_cv_layout   text,
      rating_experience  text,
      rating_profile     text,
      rating_photography text,
      rating_bio         text,
      instagram_bio      text NOT NULL DEFAULT '',
      reviewer_note      text NOT NULL DEFAULT '',
      notes_doc          jsonb,
      created_at         timestamptz NOT NULL DEFAULT now(),
      updated_at         timestamptz NOT NULL DEFAULT now(),
      sent_at            timestamptz,
      files_deleted_at   timestamptz,
      user_id            text
    )
  `;
  await sql`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS user_id text`;
  await sql`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS paid_at timestamptz`;
  await sql`
    CREATE INDEX IF NOT EXISTS reviews_user_created_idx
    ON reviews (user_id, created_at DESC)
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS reviews_status_created_idx
    ON reviews (status, created_at DESC)
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS reviews_sent_cleanup_idx
    ON reviews (sent_at)
    WHERE status = 'sent' AND files_deleted_at IS NULL
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS review_images (
      id          text PRIMARY KEY,
      review_id   text NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      slot        integer NOT NULL,
      tag         text NOT NULL DEFAULT '',
      image_type  text NOT NULL,
      image_size  integer NOT NULL,
      image_bytes bytea NOT NULL,
      created_at  timestamptz NOT NULL DEFAULT now(),
      UNIQUE (review_id, slot)
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS review_images_review_idx
    ON review_images (review_id, slot ASC)
  `;
  console.log("✔ Tables `reviews` and `review_images` are ready.");

  const dataFile = path.join(projectRoot, "data", "jobs.json");
  if (!fs.existsSync(dataFile)) {
    console.log("• No data/jobs.json found — nothing to import. Table is empty and ready.");
    return;
  }

  let jobs;
  try {
    jobs = JSON.parse(fs.readFileSync(dataFile, "utf-8"));
  } catch (err) {
    console.error(`✖ Could not parse data/jobs.json: ${err.message}`);
    process.exit(1);
  }

  if (!Array.isArray(jobs) || jobs.length === 0) {
    console.log("• data/jobs.json has no postings — table left as is.");
    return;
  }

  let imported = 0;
  for (const j of jobs) {
    if (!j || !j.id || !j.role || !j.venue || !j.city) {
      console.warn(`  ⚠ Skipped a posting missing id/role/venue/city: ${JSON.stringify(j?.role ?? j)}`);
      continue;
    }
    await sql`
      INSERT INTO jobs (
        id, role, venue, city, country, description,
        apply_method, apply_contact, instagram_url, status, posted_at, admin_date
      ) VALUES (
        ${j.id}, ${j.role}, ${j.venue}, ${j.city}, ${j.country ?? ""}, ${j.description ?? ""},
        ${j.applyMethod ?? "instagram"}, ${j.applyContact ?? ""}, ${j.instagramUrl ?? ""},
        ${j.status ?? "open"}, ${j.postedAt ?? new Date().toISOString().slice(0, 10)},
        ${j.postedAt ?? new Date().toISOString().slice(0, 10)}
      )
      ON CONFLICT (id) DO UPDATE SET
        role = EXCLUDED.role,
        venue = EXCLUDED.venue,
        city = EXCLUDED.city,
        country = EXCLUDED.country,
        description = EXCLUDED.description,
        apply_method = EXCLUDED.apply_method,
        apply_contact = EXCLUDED.apply_contact,
        instagram_url = EXCLUDED.instagram_url,
        status = EXCLUDED.status,
        posted_at = EXCLUDED.posted_at,
        admin_date = COALESCE(jobs.admin_date, EXCLUDED.admin_date)
    `;
    imported += 1;
  }

  console.log(`✔ Imported/updated ${imported} posting(s) from data/jobs.json.`);
}

main()
  .then(() => sql.end())
  .then(() => {
    console.log("\nDone. Your database is ready to use. 🎉");
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("\n✖ Database setup failed:", err.message);
    await sql.end().catch(() => {});
    process.exit(1);
  });
