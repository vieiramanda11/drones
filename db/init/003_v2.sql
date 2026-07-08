-- v2/v3 (software): webhooks, autorizações SARPAS (correlação assistida),
-- método de localização da trilha (gps | triangulacao | radar).

CREATE TABLE IF NOT EXISTS webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  url TEXT NOT NULL,
  eventos TEXT[] NOT NULL DEFAULT ARRAY['incident.aberto','alerta.enviado'],
  secret TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Registro assistido de autorizações SARPAS: o operador cadastra a autorização
-- (área circular + janela de tempo + código); o Fusion sela "autorizado" quando
-- a detecção casa com serial + área + horário. (v2: integração automática futura.)
CREATE TABLE IF NOT EXISTS sarpas_authorizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  drone_serial TEXT NOT NULL,
  descricao TEXT,
  codigo_sarpas TEXT,
  centro_lat DOUBLE PRECISION NOT NULL,
  centro_lon DOUBLE PRECISION NOT NULL,
  raio_m DOUBLE PRECISION NOT NULL DEFAULT 2000,
  inicio TIMESTAMPTZ NOT NULL,
  fim TIMESTAMPTZ NOT NULL,
  criado_por UUID REFERENCES users(id),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE tracks ADD COLUMN IF NOT EXISTS metodo TEXT NOT NULL DEFAULT 'gps';
CREATE INDEX IF NOT EXISTS idx_sarpas_serial ON sarpas_authorizations (tenant_id, drone_serial, inicio, fim);
CREATE INDEX IF NOT EXISTS idx_tracks_serial ON tracks (drone_serial, first_seen DESC);
