-- One connected LinkedIn member. The access token is AES-GCM encrypted by the Worker before it
-- is stored; the key is a Worker secret, so a copy of this database cannot be used to post.
CREATE TABLE linkedin_connection (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  member_urn TEXT NOT NULL CHECK (member_urn LIKE 'urn:li:person:%'),
  member_name TEXT NOT NULL CHECK (length(member_name) BETWEEN 1 AND 200),
  sealed_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  connected_by TEXT NOT NULL REFERENCES portfolio_admins(id),
  connected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
