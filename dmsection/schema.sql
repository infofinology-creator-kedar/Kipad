-- DFO Office DM Section Management: database schema (SQLite)

CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    name          TEXT    NOT NULL,
    password_hash TEXT    NOT NULL,
    is_admin      INTEGER NOT NULL DEFAULT 0,
    created_at    REAL    NOT NULL
);

-- Every register row, task, letter and notesheet is one item.
-- `data` holds the record as JSON; `kind` says which register it belongs to.
-- Deleted items stay as tombstones (deleted = 1) so other open screens learn about the delete.
CREATE TABLE IF NOT EXISTS items (
    id          TEXT    PRIMARY KEY,
    kind        TEXT    NOT NULL,
    data        TEXT    NOT NULL,
    deleted     INTEGER NOT NULL DEFAULT 0,
    created_at  REAL    NOT NULL,
    updated_at  REAL    NOT NULL,
    updated_by  INTEGER REFERENCES users (id)
);
CREATE INDEX IF NOT EXISTS idx_items_updated ON items (updated_at);
CREATE INDEX IF NOT EXISTS idx_items_kind ON items (kind);

CREATE TABLE IF NOT EXISTS uploads (
    id           TEXT    PRIMARY KEY,
    filename     TEXT    NOT NULL,
    stored_name  TEXT    NOT NULL,
    mimetype     TEXT    NOT NULL,
    size         INTEGER NOT NULL,
    uploaded_by  INTEGER REFERENCES users (id),
    created_at   REAL    NOT NULL
);
