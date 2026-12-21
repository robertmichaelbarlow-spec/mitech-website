-- SEO system step 1: where each enquiry came from, and blog drafts that Bob approves.
ALTER TABLE quotes ADD COLUMN landing TEXT;
ALTER TABLE quotes ADD COLUMN referrer TEXT;
ALTER TABLE quotes ADD COLUMN source TEXT;
ALTER TABLE quotes ADD COLUMN heard TEXT;
ALTER TABLE posts ADD COLUMN status TEXT DEFAULT 'live';
ALTER TABLE posts ADD COLUMN token TEXT;
ALTER TABLE posts ADD COLUMN origin TEXT;
ALTER TABLE posts ADD COLUMN bob TEXT;
ALTER TABLE posts ADD COLUMN approved_at TEXT;
