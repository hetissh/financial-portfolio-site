-- Agents (MCP clients) that admins let edit the portfolio. Only SHA-256 hashes of codes and
-- tokens are stored. Times are Unix milliseconds.
CREATE TABLE mcp_clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  redirect_uris TEXT NOT NULL CHECK (json_valid(redirect_uris)),
  created_at INTEGER NOT NULL
);

CREATE TABLE mcp_codes (
  hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  admin_id TEXT NOT NULL REFERENCES portfolio_admins (id),
  admin_version INTEGER NOT NULL,
  redirect_uri TEXT NOT NULL,
  challenge TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE mcp_grants (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  admin_id TEXT NOT NULL REFERENCES portfolio_admins (id),
  admin_version INTEGER NOT NULL,
  access_hash TEXT NOT NULL UNIQUE,
  access_expires_at INTEGER NOT NULL,
  refresh_hash TEXT NOT NULL UNIQUE,
  refresh_expires_at INTEGER NOT NULL,
  previous_refresh_hash TEXT,
  rotated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);
CREATE INDEX mcp_grants_previous_refresh ON mcp_grants (previous_refresh_hash);
