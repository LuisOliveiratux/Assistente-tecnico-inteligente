CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'technician')),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS network_assets (
    id BIGSERIAL PRIMARY KEY,
    city_code TEXT NOT NULL,
    name TEXT NOT NULL,
    asset_key TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('cto', 'box', 'pop', 'cable', 'route', 'unknown')),
    geom geometry(Geometry, 4326) NOT NULL,
    source_filename TEXT NOT NULL,
    folder_path TEXT,
    properties JSONB NOT NULL DEFAULT '{}'::jsonb,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (city_code, asset_key)
);
CREATE INDEX IF NOT EXISTS network_assets_geom_gix ON network_assets USING GIST (geom);
CREATE INDEX IF NOT EXISTS network_assets_kind_idx ON network_assets (kind, city_code);

-- CTO identity is the stable name from the network plan. Unknown values remain NULL
-- until a spreadsheet or a Zabbix mapping supplies them.
CREATE TABLE IF NOT EXISTS ctos (
    name TEXT PRIMARY KEY,
    asset_id BIGINT NOT NULL UNIQUE REFERENCES network_assets(id) ON DELETE CASCADE,
    feeder_cable_id BIGINT,
    feeder_fiber_number INTEGER,
    splitter_type TEXT,
    customer_count INTEGER CHECK (customer_count IS NULL OR customer_count >= 0),
    zabbix_item_id TEXT,
    signal_dbm DOUBLE PRECISION,
    signal_updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS boxes (
    id BIGSERIAL PRIMARY KEY,
    city_code TEXT NOT NULL,
    name TEXT NOT NULL,
    asset_id BIGINT NOT NULL UNIQUE REFERENCES network_assets(id) ON DELETE CASCADE,
    fusion_description TEXT,
    UNIQUE (city_code, name)
);

CREATE TABLE IF NOT EXISTS network_cables (
    id BIGSERIAL PRIMARY KEY,
    city_code TEXT NOT NULL,
    name TEXT NOT NULL,
    asset_id BIGINT UNIQUE REFERENCES network_assets(id) ON DELETE SET NULL,
    fiber_count INTEGER CHECK (fiber_count IS NULL OR fiber_count > 0),
    UNIQUE (city_code, name)
);
ALTER TABLE ctos DROP CONSTRAINT IF EXISTS ctos_feeder_cable_id_fkey;
ALTER TABLE ctos ADD CONSTRAINT ctos_feeder_cable_id_fkey
    FOREIGN KEY (feeder_cable_id) REFERENCES network_cables(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS cable_fibers (
    id BIGSERIAL PRIMARY KEY,
    cable_id BIGINT NOT NULL REFERENCES network_cables(id) ON DELETE CASCADE,
    fiber_number INTEGER NOT NULL CHECK (fiber_number > 0),
    color TEXT,
    UNIQUE (cable_id, fiber_number)
);
ALTER TABLE ctos DROP CONSTRAINT IF EXISTS ctos_feeder_fiber_fkey;
ALTER TABLE ctos ADD CONSTRAINT ctos_feeder_fiber_fkey
    FOREIGN KEY (feeder_cable_id, feeder_fiber_number)
    REFERENCES cable_fibers(cable_id, fiber_number) ON DELETE SET NULL;

-- Each row is one physical fusion between a fiber in an incoming cable and a
-- fiber in an outgoing cable inside a closure. No connection is inferred from KML.
CREATE TABLE IF NOT EXISTS fiber_connections (
    id BIGSERIAL PRIMARY KEY,
    box_id BIGINT NOT NULL REFERENCES boxes(id) ON DELETE CASCADE,
    incoming_fiber_id BIGINT NOT NULL REFERENCES cable_fibers(id) ON DELETE CASCADE,
    outgoing_fiber_id BIGINT NOT NULL REFERENCES cable_fibers(id) ON DELETE CASCADE,
    loss_db DOUBLE PRECISION CHECK (loss_db IS NULL OR loss_db >= 0),
    description TEXT,
    UNIQUE (box_id, incoming_fiber_id, outgoing_fiber_id)
);
-- A fusão pertence a uma caixa ou a uma CTO, nunca às duas.
ALTER TABLE fiber_connections ALTER COLUMN box_id DROP NOT NULL;
ALTER TABLE fiber_connections ADD COLUMN IF NOT EXISTS cto_name TEXT
    REFERENCES ctos(name) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE fiber_connections ADD COLUMN IF NOT EXISTS via_splitter TEXT;
ALTER TABLE fiber_connections ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE fiber_connections DROP CONSTRAINT IF EXISTS fiber_connections_owner_check;
ALTER TABLE fiber_connections ADD CONSTRAINT fiber_connections_owner_check
    CHECK (num_nonnulls(box_id, cto_name) = 1);
CREATE UNIQUE INDEX IF NOT EXISTS fiber_connections_cto_uidx
    ON fiber_connections (cto_name, incoming_fiber_id, outgoing_fiber_id) WHERE cto_name IS NOT NULL;
-- Portas de atendimento lidas do esquemático da CTO.
CREATE TABLE IF NOT EXISTS cto_ports (
    cto_name TEXT NOT NULL REFERENCES ctos(name) ON UPDATE CASCADE ON DELETE CASCADE,
    splitter TEXT NOT NULL,
    port INTEGER NOT NULL CHECK (port > 0),
    customer_code TEXT NOT NULL,
    customer_label TEXT,
    PRIMARY KEY (cto_name, splitter, port)
);
CREATE INDEX IF NOT EXISTS fiber_connections_in_idx ON fiber_connections (incoming_fiber_id);
CREATE INDEX IF NOT EXISTS fiber_connections_out_idx ON fiber_connections (outgoing_fiber_id);

CREATE TABLE IF NOT EXISTS cto_signal_history (
    id BIGSERIAL PRIMARY KEY,
    cto_name TEXT NOT NULL REFERENCES ctos(name) ON DELETE CASCADE,
    signal_dbm DOUBLE PRECISION NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    source TEXT NOT NULL DEFAULT 'zabbix'
);
CREATE INDEX IF NOT EXISTS cto_signal_history_cto_time_idx ON cto_signal_history (cto_name, observed_at DESC);

-- Telegram alert inbox: preserve the raw alert and parsed fields so administrators
-- can review unmatched messages and improve the parser without losing telemetry.
CREATE TABLE IF NOT EXISTS telegram_events (
    id BIGSERIAL PRIMARY KEY,
    update_id BIGINT UNIQUE,
    chat_id TEXT NOT NULL,
    message_id BIGINT,
    message_text TEXT NOT NULL,
    event_type TEXT NOT NULL DEFAULT 'unclassified',
    asset_name TEXT REFERENCES ctos(name) ON UPDATE CASCADE ON DELETE SET NULL,
    signal_dbm DOUBLE PRECISION,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    telegram_date TIMESTAMPTZ,
    parse_status TEXT NOT NULL DEFAULT 'unmatched'
      CHECK (parse_status IN ('matched', 'unmatched', 'duplicate')),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS telegram_events_time_idx ON telegram_events (received_at DESC);
CREATE INDEX IF NOT EXISTS telegram_events_asset_time_idx ON telegram_events (asset_name, received_at DESC);

CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY,
    original_filename TEXT NOT NULL,
    stored_path TEXT NOT NULL,
    sha256 TEXT NOT NULL UNIQUE,
    mime_type TEXT,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'ready', 'failed')),
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    indexed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS document_chunks (
    id BIGSERIAL PRIMARY KEY,
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding vector(1024) NOT NULL,
    UNIQUE (document_id, chunk_index)
);
CREATE INDEX IF NOT EXISTS document_chunks_embedding_hnsw
    ON document_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS documents_status_idx ON documents (status, created_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'Nova conversa',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_user_updated_idx
    ON conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS messages (
    id BIGSERIAL PRIMARY KEY,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    origin TEXT NOT NULL DEFAULT 'text' CHECK (origin IN ('text', 'voice')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conversation_created_idx
    ON messages (conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK (category IN ('assistant', 'network', 'manual', 'session')),
    action TEXT NOT NULL,
    target TEXT,
    device TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_user_created_idx
    ON audit_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_user_category_created_idx
    ON audit_logs (user_id, category, created_at DESC);

CREATE TABLE IF NOT EXISTS schematic_import_jobs (
    id UUID PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    city_code TEXT,
    status TEXT NOT NULL CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
    total_files INT NOT NULL DEFAULT 0,
    processed_files INT NOT NULL DEFAULT 0,
    ok_count INT NOT NULL DEFAULT 0,
    warning_count INT NOT NULL DEFAULT 0,
    error_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS schematic_import_items (
    id BIGSERIAL PRIMARY KEY,
    job_id UUID NOT NULL REFERENCES schematic_import_jobs(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    asset_type TEXT,
    asset_name TEXT,
    status TEXT NOT NULL CHECK (status IN ('ok', 'warning', 'error')),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS schematic_import_items_job_status_idx
    ON schematic_import_items (job_id, status);