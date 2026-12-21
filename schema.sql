CREATE TABLE IF NOT EXISTS quotes (id TEXT PRIMARY KEY, at TEXT, name TEXT, phone TEXT, email TEXT, postcode TEXT, want TEXT, msg TEXT, page TEXT, photos INTEGER, ip_country TEXT, status TEXT,
  landing TEXT, referrer TEXT, source TEXT, heard TEXT);
CREATE TABLE IF NOT EXISTS quote_photos (quote_id TEXT, n INTEGER, jpeg BLOB, PRIMARY KEY (quote_id, n));
CREATE TABLE IF NOT EXISTS posts (slug TEXT PRIMARY KEY, at TEXT, date TEXT, title TEXT, summary TEXT, body TEXT, photo TEXT,
  status TEXT DEFAULT 'live', token TEXT, origin TEXT, bob TEXT, approved_at TEXT);
-- A database made before 2026-12-21 needs: npx wrangler d1 execute mitech-gates-site --remote --file migrations/2026-12-21-seo.sql
