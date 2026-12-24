-- The last known LinkedIn post for each note. LinkedIn does not let the site read a member's
-- posts, so this record is the only way to find, update or delete one. There is no foreign key:
-- a row must outlive its note until the post has been deleted from LinkedIn.
CREATE TABLE linkedin_post (
  note_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  -- 'posting' is written before the request, so an interrupted one is never repeated blindly.
  state TEXT NOT NULL CHECK (state IN ('posting', 'posted', 'failed', 'unknown')),
  member_urn TEXT NOT NULL,
  post_urn TEXT,
  caption TEXT NOT NULL,
  link TEXT NOT NULL,
  message TEXT,
  -- Milliseconds since the epoch, to recognise a request that never finished.
  changed_at INTEGER NOT NULL,
  CHECK (state <> 'posted' OR post_urn IS NOT NULL)
);
