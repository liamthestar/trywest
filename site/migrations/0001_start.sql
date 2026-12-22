-- Only a hash of each device's token is kept. No names, no emails, no text.
CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  plan TEXT NOT NULL DEFAULT 'free',
  created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE usage (
  device TEXT NOT NULL REFERENCES devices (id),
  month TEXT NOT NULL,
  tokens INTEGER NOT NULL,
  PRIMARY KEY (device, month)
) STRICT;

-- Daily totals: 'tokens' for everyone, and new devices per network (a hash that changes each day).
CREATE TABLE daily (
  day TEXT NOT NULL,
  what TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY (day, what)
) STRICT;
