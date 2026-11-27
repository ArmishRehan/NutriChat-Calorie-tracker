/**
 * Ordered schema migrations. Each entry upgrades the DB from `version - 1` to `version`.
 * NEVER edit a migration that has shipped to the phone — append a new one instead.
 */
export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
CREATE TABLE settings (
  key   TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE profile (
  id                      INTEGER PRIMARY KEY CHECK (id = 1),
  name                    TEXT NOT NULL,
  sex                     TEXT NOT NULL CHECK (sex IN ('male','female')),
  date_of_birth           TEXT NOT NULL,
  height_cm               REAL NOT NULL,
  activity_level          TEXT NOT NULL,
  goal                    TEXT NOT NULL CHECK (goal IN ('lose','maintain','gain')),
  target_rate_kg_per_week REAL NOT NULL DEFAULT 0,
  target_weight_kg        REAL,
  updated_at              TEXT NOT NULL
);

CREATE TABLE goals (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  effective_date  TEXT NOT NULL,
  kcal            REAL NOT NULL,
  protein_g       REAL NOT NULL,
  carbs_g         REAL NOT NULL,
  fat_g           REAL NOT NULL,
  water_ml        REAL NOT NULL DEFAULT 2500,
  created_at      TEXT NOT NULL
);
CREATE INDEX idx_goals_effective_date ON goals(effective_date);

CREATE TABLE food_entries (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  date        TEXT NOT NULL,
  meal_type   TEXT NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner','snack')),
  name        TEXT NOT NULL,
  quantity    REAL NOT NULL DEFAULT 1,
  unit        TEXT NOT NULL DEFAULT 'serving',
  grams       REAL,
  kcal        REAL NOT NULL,
  protein_g   REAL NOT NULL DEFAULT 0,
  carbs_g     REAL NOT NULL DEFAULT 0,
  fat_g       REAL NOT NULL DEFAULT 0,
  fiber_g     REAL,
  sugar_g     REAL,
  sodium_mg   REAL,
  source      TEXT NOT NULL CHECK (source IN ('ai_text','ai_photo','favourite','manual')),
  confidence  TEXT CHECK (confidence IN ('high','medium','low')),
  assumptions TEXT,
  photo_uri   TEXT,
  chat_message_id INTEGER,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX idx_food_entries_date ON food_entries(date);

CREATE TABLE exercise_entries (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  date           TEXT NOT NULL,
  name           TEXT NOT NULL,
  duration_min   REAL,
  intensity      TEXT,
  kcal_burned    REAL NOT NULL,
  source         TEXT NOT NULL CHECK (source IN ('ai_text','manual')),
  confidence     TEXT CHECK (confidence IN ('high','medium','low')),
  notes          TEXT,
  chat_message_id INTEGER,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX idx_exercise_entries_date ON exercise_entries(date);

CREATE TABLE weight_entries (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  date       TEXT NOT NULL,
  weight_kg  REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_weight_entries_date ON weight_entries(date);

CREATE TABLE water_entries (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  date       TEXT NOT NULL,
  ml         REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_water_entries_date ON water_entries(date);

CREATE TABLE favourites (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('item','meal')),
  meal_type    TEXT CHECK (meal_type IN ('breakfast','lunch','dinner','snack')),
  use_count    INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE favourite_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  favourite_id INTEGER NOT NULL REFERENCES favourites(id) ON DELETE CASCADE,
  position     INTEGER NOT NULL DEFAULT 0,
  name         TEXT NOT NULL,
  quantity     REAL NOT NULL DEFAULT 1,
  unit         TEXT NOT NULL DEFAULT 'serving',
  grams        REAL,
  kcal         REAL NOT NULL,
  protein_g    REAL NOT NULL DEFAULT 0,
  carbs_g      REAL NOT NULL DEFAULT 0,
  fat_g        REAL NOT NULL DEFAULT 0,
  fiber_g      REAL,
  sugar_g      REAL,
  sodium_mg    REAL
);
CREATE INDEX idx_favourite_items_fav ON favourite_items(favourite_id);

CREATE TABLE chat_messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  date        TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('user','assistant')),
  text        TEXT,
  photo_uri   TEXT,
  parsed_json TEXT,
  status      TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','pending','failed')),
  card_state  TEXT CHECK (card_state IN ('draft','saved','discarded')),
  error       TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_chat_messages_date ON chat_messages(date);

CREATE TABLE api_usage (
  date          TEXT PRIMARY KEY NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
`,
  },
  {
    version: 2,
    name: 'link weight and water entries to chat cards',
    sql: `
ALTER TABLE weight_entries ADD COLUMN chat_message_id INTEGER;
ALTER TABLE water_entries ADD COLUMN chat_message_id INTEGER;
CREATE INDEX idx_food_entries_chat ON food_entries(chat_message_id);
CREATE INDEX idx_exercise_entries_chat ON exercise_entries(chat_message_id);
CREATE INDEX idx_weight_entries_chat ON weight_entries(chat_message_id);
CREATE INDEX idx_water_entries_chat ON water_entries(chat_message_id);
`,
  },
];

export const LATEST_SCHEMA_VERSION = migrations[migrations.length - 1]?.version ?? 0;
