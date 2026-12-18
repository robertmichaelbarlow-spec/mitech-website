CREATE TABLE IF NOT EXISTS quotes (id TEXT PRIMARY KEY, at TEXT, name TEXT, phone TEXT, email TEXT, postcode TEXT, want TEXT, msg TEXT, page TEXT, photos INTEGER, ip_country TEXT, status TEXT);
CREATE TABLE IF NOT EXISTS quote_photos (quote_id TEXT, n INTEGER, jpeg BLOB, PRIMARY KEY (quote_id, n));
