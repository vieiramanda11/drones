-- Schema MVP — Plataforma de Monitoramento de Espaço Aéreo
-- Camada A (casca SaaS) + Camada B (núcleo tempo real). Ver doc de arquitetura, seção 6.

CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- Camada A ----------

CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  plano TEXT NOT NULL DEFAULT 'tier1',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'operador' CHECK (papel IN ('admin','operador','leitor')),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  nome TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Camada B ----------

CREATE TABLE sensors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'rf_passivo',
  modelo TEXT,
  source TEXT NOT NULL DEFAULT 'dji_droneid',
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'offline',
  ultima_leitura TIMESTAMPTZ
);

CREATE TABLE geofences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  nome TEXT NOT NULL,
  geom GEOGRAPHY(POLYGON, 4326) NOT NULL,
  severidade TEXT NOT NULL DEFAULT 'media' CHECK (severidade IN ('baixa','media','alta','critica')),
  regras JSONB NOT NULL DEFAULT '{}',
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- FRZs embutidas (ICA 100-40): zonas onde voo é proibido/restrito por norma.
CREATE TABLE frz_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  categoria TEXT NOT NULL, -- presidio | infra_critica | aerodromo | outra
  geom GEOGRAPHY(POLYGON, 4326) NOT NULL,
  fonte TEXT NOT NULL DEFAULT 'ICA 100-40 (base embutida v0)'
);

CREATE TABLE watchlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('white','black')),
  drone_serial TEXT NOT NULL,
  nota TEXT,
  autor_id UUID REFERENCES users(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, drone_serial)
);

CREATE TABLE tracks (
  id UUID PRIMARY KEY,
  site_id UUID NOT NULL REFERENCES sites(id),
  drone_serial TEXT,
  make_model TEXT,
  autorizado TEXT NOT NULL DEFAULT 'desconhecido' CHECK (autorizado IN ('autorizado','nao_autorizado','desconhecido')),
  first_seen TIMESTAMPTZ NOT NULL,
  last_seen TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','encerrado'))
);

CREATE TABLE incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id),
  track_id UUID NOT NULL REFERENCES tracks(id),
  geofence_id UUID REFERENCES geofences(id),
  drone_serial TEXT,
  make_model TEXT,
  autorizado TEXT NOT NULL DEFAULT 'desconhecido',
  severidade_max TEXT NOT NULL DEFAULT 'media',
  inicio TIMESTAMPTZ NOT NULL,
  fim TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto','reconhecido','encerrado'))
);

CREATE TABLE alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES incidents(id),
  canal TEXT NOT NULL, -- whatsapp | email | push | link_publico
  destino TEXT,
  mensagem TEXT,
  enviado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  status_entrega TEXT NOT NULL DEFAULT 'pendente' -- enviado | falha | simulado
);

-- Laudo-evidência: append-only, com hash de integridade (cadeia de custódia).
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES incidents(id),
  gerado_por UUID REFERENCES users(id),
  gerado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  pdf_path TEXT NOT NULL,
  sha256 TEXT NOT NULL
);

CREATE TABLE audit_log (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID,
  user_id UUID,
  acao TEXT NOT NULL,
  alvo TEXT,
  detalhes JSONB,
  ts TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE share_tokens (
  token TEXT PRIMARY KEY,
  incident_id UUID NOT NULL REFERENCES incidents(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira_em TIMESTAMPTZ NOT NULL
);

-- ---------- Série temporal (hypertable Timescale) ----------

CREATE TABLE track_points (
  ts TIMESTAMPTZ NOT NULL,
  track_id UUID NOT NULL,
  site_id UUID NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  alt_m DOUBLE PRECISION,
  speed_mps DOUBLE PRECISION,
  heading_deg DOUBLE PRECISION,
  rssi DOUBLE PRECISION,
  pilot_lat DOUBLE PRECISION,
  pilot_lon DOUBLE PRECISION,
  source TEXT,
  sensor_id UUID
);

SELECT create_hypertable('track_points', 'ts');
CREATE INDEX idx_track_points_track ON track_points (track_id, ts DESC);
-- Retenção padrão 30 dias (LGPD: minimização; configurável por tenant em fase futura)
SELECT add_retention_policy('track_points', INTERVAL '30 days');

CREATE INDEX idx_incidents_site ON incidents (site_id, inicio DESC);
CREATE INDEX idx_geofences_site ON geofences (site_id) WHERE ativo;
