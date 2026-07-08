-- v3 (software): feature flags (tenant + default global) e base SISANT (dados
-- abertos ANAC) para enriquecer o laudo cruzando serial detectado × cadastro.

CREATE TABLE IF NOT EXISTS feature_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id),   -- NULL = default global
  chave TEXT NOT NULL,
  valor JSONB NOT NULL DEFAULT 'false',
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, chave)
);

-- Defaults globais (tenant_id NULL). Efetivo p/ tenant = override do tenant, senão global.
INSERT INTO feature_flags (tenant_id, chave, valor) VALUES
  (NULL, 'map_dark', 'true'),
  (NULL, 'map_satellite', 'true'),
  (NULL, 'map_provider_maptiler', 'false'),
  (NULL, 'adsb_traffic', 'true'),
  (NULL, 'sisant_enrichment', 'true')
ON CONFLICT (tenant_id, chave) DO NOTHING;

-- Cadastro SISANT (dados abertos dados.gov.br). Cross-ref por número de série do
-- fabricante (quando o export traz) ou pelo código ANAC (PP/PR/PS + 9 dígitos).
CREATE TABLE IF NOT EXISTS sisant_registros (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_aeronave TEXT,
  numero_serie TEXT,
  operador TEXT,
  cpf_cnpj_masc TEXT,       -- já vem mascarado no dado aberto (LGPD)
  fabricante TEXT,
  modelo TEXT,
  tipo_uso TEXT,            -- recreativo | nao_recreativo | especifico
  ramo_atividade TEXT,
  validade DATE,
  importado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sisant_serie ON sisant_registros (numero_serie);
CREATE INDEX IF NOT EXISTS idx_sisant_codigo ON sisant_registros (codigo_aeronave);

-- Seed de demonstração: o drone de inspeção (whitelist) TEM cadastro válido;
-- o intruso NÃO aparece no SISANT — no laudo isso vira indício de irregularidade.
INSERT INTO sisant_registros (codigo_aeronave, numero_serie, operador, cpf_cnpj_masc, fabricante, modelo, tipo_uso, ramo_atividade, validade) VALUES
  ('PP123456789', 'DJI-INSPECAO-001', 'Refinaria Demo Manutenção Ltda', '**.***.***/0001-**', 'DJI', 'Mavic 3E', 'nao_recreativo', 'Inspeção industrial', '2027-12-31'),
  ('PR987654321', 'DJI-SARPAS-DEMO-001', 'Aerofoto Serviços Ltda', '**.***.***/0001-**', 'DJI', 'Matrice 350 RTK', 'nao_recreativo', 'Levantamento aéreo', '2027-06-30'),
  ('PP555444333', 'DJI-0000EXEMPLO0001', 'João da Silva', '***.456.789-**', 'DJI', 'Mini 4 Pro', 'recreativo', NULL, '2026-11-30')
ON CONFLICT DO NOTHING;
