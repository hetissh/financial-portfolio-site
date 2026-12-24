-- OAuth is off until enabled by an administrator. In-flight callbacks are short lived.
CREATE TABLE linkedin_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1))
);

INSERT INTO linkedin_settings (id) VALUES (1);

CREATE TABLE linkedin_oauth_state (
  digest TEXT PRIMARY KEY CHECK (length(digest) = 64),
  browser_digest TEXT NOT NULL CHECK (length(browser_digest) = 64),
  admin_id TEXT NOT NULL REFERENCES portfolio_admins(id),
  admin_version INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX linkedin_oauth_state_expiry ON linkedin_oauth_state (expires_at);

-- A disable-and-reenable must not revive an authorization started under the old opt-in.
CREATE TRIGGER linkedin_clear_state_on_disable
AFTER UPDATE OF enabled ON linkedin_settings
WHEN NEW.enabled = 0
BEGIN
  DELETE FROM linkedin_oauth_state;
END;
