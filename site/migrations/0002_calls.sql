-- Seconds of calls West has written down, per device and month. The sound and the words are never stored.
ALTER TABLE usage ADD COLUMN seconds INTEGER NOT NULL DEFAULT 0;
