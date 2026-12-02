-- FindMe initial schema. Forward-only. All timestamps are UTC ISO-8601 strings.

CREATE TABLE admin_users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  password_changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX idx_sessions_admin ON admin_sessions(admin_id);

CREATE TABLE categories (
  slug TEXT PRIMARY KEY,
  name_ru TEXT NOT NULL,
  name_kk TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE locations (
  slug TEXT PRIMARY KEY,
  name_ru TEXT NOT NULL,
  name_kk TEXT NOT NULL,
  zone TEXT NOT NULL DEFAULT 'school',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE storage_slots (
  code TEXT PRIMARY KEY,
  zone TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  code TEXT UNIQUE,
  title_ru TEXT NOT NULL,
  title_kk TEXT NOT NULL DEFAULT '',
  description_public TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL REFERENCES categories(slug),
  primary_color TEXT NOT NULL DEFAULT 'unknown',
  secondary_colors TEXT NOT NULL DEFAULT '[]',
  attributes TEXT NOT NULL DEFAULT '{}',
  vision TEXT,
  search_keywords TEXT NOT NULL DEFAULT '',
  location TEXT REFERENCES locations(slug),
  found_on TEXT NOT NULL,
  storage_slot TEXT REFERENCES storage_slots(code),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','in_storage','reserved','returned','archived')),
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0,1)),
  private_notes TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  stored_at TEXT,
  returned_at TEXT,
  archived_at TEXT
);
CREATE INDEX idx_items_public ON items(is_published, status, found_on DESC);
CREATE INDEX idx_items_category ON items(category, status);
CREATE INDEX idx_items_location ON items(location);
CREATE INDEX idx_items_color ON items(primary_color);

CREATE VIRTUAL TABLE items_fts USING fts5(
  code, title_ru, title_kk, description_public, search_keywords,
  content='items', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER items_ai AFTER INSERT ON items BEGIN
  INSERT INTO items_fts(rowid, code, title_ru, title_kk, description_public, search_keywords)
  VALUES (new.id, new.code, new.title_ru, new.title_kk, new.description_public, new.search_keywords);
END;
CREATE TRIGGER items_ad AFTER DELETE ON items BEGIN
  INSERT INTO items_fts(items_fts, rowid, code, title_ru, title_kk, description_public, search_keywords)
  VALUES ('delete', old.id, old.code, old.title_ru, old.title_kk, old.description_public, old.search_keywords);
END;
CREATE TRIGGER items_au AFTER UPDATE OF code, title_ru, title_kk, description_public, search_keywords ON items BEGIN
  INSERT INTO items_fts(items_fts, rowid, code, title_ru, title_kk, description_public, search_keywords)
  VALUES ('delete', old.id, old.code, old.title_ru, old.title_kk, old.description_public, old.search_keywords);
  INSERT INTO items_fts(rowid, code, title_ru, title_kk, description_public, search_keywords)
  VALUES (new.id, new.code, new.title_ru, new.title_kk, new.description_public, new.search_keywords);
END;

CREATE TABLE item_images (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  media_key TEXT NOT NULL UNIQUE,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_item_images_item ON item_images(item_id, sort);

CREATE TABLE lost_reports (
  id INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL REFERENCES categories(slug),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT 'unknown',
  lost_on TEXT,
  location TEXT REFERENCES locations(slug),
  private_details TEXT NOT NULL DEFAULT '',
  media_key TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','matched','resolved','closed')),
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_lost_status ON lost_reports(status, category);

CREATE TABLE qr_tags (
  id TEXT PRIMARY KEY,
  owner_token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  revoked_at TEXT
);

CREATE TABLE found_reports (
  id INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  category TEXT REFERENCES categories(slug),
  description TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'unknown',
  found_on TEXT,
  location TEXT REFERENCES locations(slug),
  media_key TEXT,
  tag_id TEXT REFERENCES qr_tags(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  item_id INTEGER REFERENCES items(id),
  decision_reason TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_found_status ON found_reports(status);
CREATE INDEX idx_found_tag ON found_reports(tag_id);

CREATE TABLE claims (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id),
  token_hash TEXT NOT NULL UNIQUE,
  evidence TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','cancelled','completed')),
  decision_reason TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_at TEXT,
  completed_at TEXT
);
CREATE INDEX idx_claims_item ON claims(item_id, status);
CREATE INDEX idx_claims_status ON claims(status);
-- At most one approved claim per item at any time.
CREATE UNIQUE INDEX uq_claims_one_approved ON claims(item_id) WHERE status = 'approved';

-- The pickup code is derived from the claimant's tracking token + nonce (HMAC), so the server never
-- stores it in plaintext. code_hash is filled the first time the claimant opens /track.
CREATE TABLE pickup_credentials (
  id INTEGER PRIMARY KEY,
  claim_id INTEGER NOT NULL REFERENCES claims(id),
  nonce TEXT NOT NULL,
  code_hash TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at TEXT NOT NULL,
  used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX idx_pickup_claim ON pickup_credentials(claim_id);

CREATE TABLE matches (
  id INTEGER PRIMARY KEY,
  lost_report_id INTEGER NOT NULL REFERENCES lost_reports(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  score REAL NOT NULL,
  features TEXT NOT NULL,
  algo_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested','confirmed','dismissed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (lost_report_id, item_id)
);
CREATE INDEX idx_matches_status ON matches(status, score DESC);
CREATE INDEX idx_matches_item ON matches(item_id);

CREATE TABLE school_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY,
  ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  admin_id INTEGER REFERENCES admin_users(id),
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  meta TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX idx_audit_ts ON audit_logs(ts DESC);

CREATE TABLE ai_usage (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  client_hash TEXT NOT NULL DEFAULT '*',
  count INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, client_hash)
);

CREATE TABLE rate_limit_counters (
  bucket TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, key_hash, window_start)
);

-- Reference data (school-neutral; editable in admin settings).
INSERT INTO categories (slug, name_ru, name_kk, aliases, sort) VALUES
 ('backpack','Рюкзаки и сумки','Рюкзактар мен сөмкелер','["рюкзак","сумка","портфель","ранец","backpack","bag","сөмке","рюкзак"]',1),
 ('bottle','Бутылки','Бөтелкелер','["бутылка","бутылочка","термос","bottle","бөтелке","су"]',2),
 ('headphones','Наушники','Құлаққаптар','["наушники","airpods","эйрподсы","кейс","headphones","earbuds","құлаққап"]',3),
 ('pencil_case','Пеналы','Қаламсауыттар','["пенал","pencil case","қаламсауыт","пенал"]',4),
 ('book','Книги и тетради','Кітаптар мен дәптерлер','["книга","учебник","тетрадь","дневник","book","кітап","дәптер","оқулық"]',5),
 ('clothing','Одежда','Киім','["куртка","кофта","шапка","шарф","худи","пиджак","jacket","киім","күрте","бөрік"]',6),
 ('accessory','Аксессуары','Аксессуарлар','["часы","очки","браслет","ключи","брелок","кошелёк","watch","glasses","keys","сағат","көзілдірік","кілт","әмиян"]',7),
 ('sports','Спортивные вещи','Спорттық заттар','["мяч","кроссовки","форма","спортивная","ball","sneakers","доп","кроссовка"]',8),
 ('electronics','Электроника','Электроника','["телефон","зарядка","калькулятор","кабель","charger","phone","зарядтағыш"]',9),
 ('stationery','Канцелярия','Кеңсе тауарлары','["ручка","линейка","циркуль","карандаш","pen","қалам","сызғыш"]',10),
 ('other','Другое','Басқа','[]',99);

INSERT INTO locations (slug, name_ru, name_kk, zone, sort) VALUES
 ('classroom','Учебный кабинет','Оқу кабинеті','school',1),
 ('corridor','Коридор','Дәліз','school',2),
 ('canteen','Столовая','Асхана','school',3),
 ('gym','Спортзал','Спорт залы','school',4),
 ('locker_room','Раздевалка','Киім ауыстыратын бөлме','school',5),
 ('library','Библиотека','Кітапхана','school',6),
 ('assembly_hall','Актовый зал','Мәжіліс залы','school',7),
 ('schoolyard','Школьный двор','Мектеп ауласы','outside',8),
 ('entrance','Вход и гардероб','Кіреберіс және гардероб','school',9),
 ('unknown','Не знаю','Білмеймін','school',99);

-- Storage slots are not seeded: the administrator adds the real ones in Settings.

INSERT INTO school_settings (key, value) VALUES
 ('school_name_ru','Школа № 115'),
 ('school_name_kk','№ 115 мектеп'),
 ('city_ru','Астана'),
 ('city_kk','Астана'),
 ('address',''),
 ('point_location_ru',''),
 ('point_location_kk',''),
 ('point_hours_ru',''),
 ('point_hours_kk',''),
 ('pickup_ttl_hours','72'),
 ('retention_days_reports','180'),
 ('retention_days_returned','365');
