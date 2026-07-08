-- Conectores DECEA (AISWEB/NOTAM/WFS + SARPAS) e destinatários de notificação.

-- FRZ ganha suporte a restrição TEMPORÁRIA (NOTAM) com janela de validade e origem.
ALTER TABLE frz_zones ADD COLUMN IF NOT EXISTS notam_id TEXT;
ALTER TABLE frz_zones ADD COLUMN IF NOT EXISTS inicio TIMESTAMPTZ;
ALTER TABLE frz_zones ADD COLUMN IF NOT EXISTS fim TIMESTAMPTZ;
ALTER TABLE frz_zones ADD COLUMN IF NOT EXISTS temporaria BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE frz_zones ADD COLUMN IF NOT EXISTS atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS idx_frz_notam ON frz_zones (notam_id) WHERE notam_id IS NOT NULL;

-- Log das sincronizações com o DECEA (auditoria + status no painel).
CREATE TABLE IF NOT EXISTS decea_sync_log (
  id BIGSERIAL PRIMARY KEY,
  tipo TEXT NOT NULL,          -- frz | notam | sarpas
  fonte TEXT NOT NULL,         -- wfs | aisweb | sarpas_api | snapshot
  itens INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,        -- ok | erro
  detalhe TEXT,
  ts TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Destinatários de alerta por tenant (quem recebe WhatsApp/e-mail).
-- As CREDENCIAIS do provedor ficam em variáveis de ambiente; aqui só os destinos.
CREATE TABLE IF NOT EXISTS notification_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  canal TEXT NOT NULL CHECK (canal IN ('whatsapp','email')),
  destino TEXT NOT NULL,       -- número E.164 (whatsapp) ou e-mail
  nome TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, canal, destino)
);

-- Destinatários de demonstração (inativos por padrão até configurar credenciais).
INSERT INTO notification_targets (tenant_id, canal, destino, nome, ativo) VALUES
  ('11111111-1111-1111-1111-111111111111', 'whatsapp', '+5519999990000', 'Central de Segurança (demo)', false),
  ('11111111-1111-1111-1111-111111111111', 'email', 'seguranca@demo.com', 'Central de Segurança (demo)', false)
ON CONFLICT DO NOTHING;
