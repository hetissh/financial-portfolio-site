-- Stores the portfolio's live content and two fixed administrator slots in Cloudflare D1.
-- Only the site Worker can reach this database through its binding, so visitor filtering
-- (approved profile, published notes) is enforced in the Worker's reader code, not here.
-- Cloudflare Access authenticates admins; the Worker maps the verified email to a slot.

CREATE TABLE portfolio_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  body TEXT NOT NULL CHECK (json_valid(body) AND json_type(body) = 'object'),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE portfolio_research (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('draft', 'sample', 'published')),
  body TEXT NOT NULL CHECK (json_valid(body) AND json_type(body) = 'object'),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (
    json_extract(body, '$.id') = id AND
    json_extract(body, '$.slug') = slug AND
    json_extract(body, '$.status') = status
  )
);

CREATE INDEX portfolio_research_status ON portfolio_research (status);

CREATE TABLE portfolio_research_order (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  note_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(note_ids) AND json_type(note_ids) = 'array'),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO portfolio_research_order (id) VALUES (1);

-- Any edit to a note invalidates a reorder prepared against the previous note set.
CREATE TRIGGER portfolio_research_insert_touch_order AFTER INSERT ON portfolio_research
BEGIN
  UPDATE portfolio_research_order
  SET version = version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id = 1;
END;

CREATE TRIGGER portfolio_research_update_touch_order AFTER UPDATE ON portfolio_research
BEGIN
  UPDATE portfolio_research_order
  SET version = version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id = 1;
END;

CREATE TRIGGER portfolio_research_delete_touch_order AFTER DELETE ON portfolio_research
BEGIN
  UPDATE portfolio_research_order
  SET version = version + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id = 1;
END;

-- Email is the Cloudflare Access identity for the slot; NULL means not yet bound.
CREATE TABLE portfolio_admins (
  id TEXT PRIMARY KEY CHECK (id IN ('admin-1', 'admin-2')),
  email TEXT UNIQUE CHECK (
    email IS NULL OR (
      email = lower(trim(email)) AND length(email) BETWEEN 3 AND 254 AND instr(email, '@') > 1
    )
  ),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_login_at TEXT
);

INSERT INTO portfolio_admins (id, name) VALUES ('admin-1', 'Admin One'), ('admin-2', 'Admin Two');

-- The seed rows above are the only slots; these triggers keep exactly two fixed IDs.
CREATE TRIGGER portfolio_admins_no_insert BEFORE INSERT ON portfolio_admins
BEGIN
  SELECT RAISE(ABORT, 'Administrator slots are fixed');
END;

CREATE TRIGGER portfolio_admins_no_delete BEFORE DELETE ON portfolio_admins
BEGIN
  SELECT RAISE(ABORT, 'Administrator slots are fixed');
END;

CREATE TRIGGER portfolio_admins_fixed_id BEFORE UPDATE OF id ON portfolio_admins
WHEN NEW.id <> OLD.id
BEGIN
  SELECT RAISE(ABORT, 'Administrator slot ID cannot change');
END;

CREATE TRIGGER portfolio_admins_last_active BEFORE UPDATE OF status ON portfolio_admins
WHEN OLD.status = 'active' AND NEW.status = 'disabled' AND
  (SELECT count(*) FROM portfolio_admins WHERE status = 'active') <= 1
BEGIN
  SELECT RAISE(ABORT, 'The last active administrator cannot be disabled');
END;

CREATE TABLE portfolio_research_trash (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (json_valid(body) AND json_type(body) = 'object'),
  removed_by TEXT NOT NULL CHECK (removed_by IN ('admin-1', 'admin-2')),
  removed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
