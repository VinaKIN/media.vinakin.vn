-- D1 tạm riêng từng công ty. Không chứa dữ liệu rõ của sự kiện.
CREATE TABLE IF NOT EXISTS intake (
 id TEXT PRIMARY KEY,
 digest TEXT NOT NULL,
 sealed TEXT,
 received INTEGER NOT NULL,
 lease TEXT,
 expires INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS intake_pending ON intake (expires,received) WHERE sealed IS NOT NULL;
CREATE TRIGGER IF NOT EXISTS intake_no_conflict BEFORE UPDATE OF digest ON intake
 WHEN NEW.digest <> OLD.digest BEGIN SELECT RAISE(ABORT,'EVENT_CONFLICT'); END;
