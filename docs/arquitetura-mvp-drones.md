# Arquitetura Técnica — MVP de Detecção de Drones

**Versão 0.1 — julho/2026 · Documento de trabalho**
Companheiro do *Plano de Negócios — Plataforma de Monitoramento de Espaço Aéreo*

---

## 0. Sobre reaproveitar a stack do `feature-track`

Tentei ler seu repositório `thsvr/feature-track` para reaproveitar a stack, mas ele é **privado** — sem autenticação não consigo clonar, e por segurança eu não devo manipular credenciais/tokens (esse tipo de acesso você faz na sua máquina, nunca colando senha aqui). Duas formas de destravar:

- **Melhor:** faça upload da pasta do projeto (ou só do `package.json` / `Gemfile` / `docker-compose.yml` / estrutura de diretórios) aqui no chat, que eu adapto a arquitetura para casar exatamente com o que você já tem.
- Ou me diga em uma linha o essencial: **framework, banco, auth, deploy**.

Pelo seu perfil no GitHub, a maioria dos projetos é **JavaScript/React** e **Ruby (Rails)**. Então, abaixo, eu escrevo a arquitetura em duas camadas:

- **Camada A — "casca SaaS" (reaproveitável).** Auth, multi-tenant, papéis/permissões, billing, CRUD, dashboard, notificações. Se o `feature-track` já resolve isso em React/Rails, **reaproveite inteiro** — é commodity e não vale reescrever. Marco cada peça com **[REUSO PROVÁVEL]**.
- **Camada B — "núcleo de tempo real do espaço aéreo" (novo).** Ingestão de sensores, fusão de trilhas, geofencing, streaming ao vivo para o mapa, laudo com hash. É o que nenhum CRUD tem e onde mora o valor. Marco com **[NOVO]**.

**Regra de decisão:** se sua stack atual é Rails + React, ela cobre 100% da Camada A e você só constrói a Camada B. O único ponto onde eu recomendaria *sair* do Rails é o **serviço de ingestão em tempo real** (seção 4), que pede um runtime de streaming — mas ele vive como microserviço separado e conversa com o resto via fila, então não conflita com o que existe.

---

## 1. Requisitos que moldam a arquitetura

Diferente de um CRUD, este produto tem três exigências que forçam decisões:

1. **Tempo real de verdade.** Do sensor detectar ao alerta chegar no celular: alvo < 2 s. Isso exige stream (não polling) do sensor até o navegador.
2. **Séries temporais de alta frequência.** Cada drone emite posição várias vezes por segundo; um site movimentado gera milhões de pontos/dia. Banco relacional puro não é o lugar disso.
3. **Evidência confiável.** O laudo precisa ser íntegro (hash, carimbo de tempo) e auditável — dado, uma vez gravado, não muda.

E duas restrições herdadas do plano de negócios:

- **Hardware-agnóstico:** a arquitetura tem que aceitar sensor próprio *e* sensor comercial de terceiro (via API) sem reescrever o núcleo. → camada de **adapters**.
- **LGPD:** dado de piloto é sensível → mascaramento por papel, retenção configurável, trilha de acesso.

---

## 2. Visão de alto nível

```
  [Sensores no site]                    [Nuvem]                        [Clientes]
                                                                   
  RF passivo  ─┐                                                   
  RF direcional├─► Gateway  ──MQTT/TLS──►  Ingest Service  ──►  Message Bus
  (DJI DroneID)│   (no site)              [NOVO]              (Kafka/Redis
  Remote ID   ─┘   normaliza                                   Streams)
                   + buffer                     │                    │
                   offline                      ▼                    ▼
                                          Fusion/Tracker        WebSocket Gateway ─► Mapa ao vivo (PWA)
                                          [NOVO]                     │              (React + MapLibre)
                                          (dedup, trilha,            │
                                           triangulação)             ▼
                                                │              API SaaS [REUSO]  ─► Painel, config, billing
                                                ├──► Time-series DB (posições)     (Rails ou Node)
                                                │    [NOVO: Timescale]                  │
                                                ├──► Geofence Engine ──► Alert Svc ─► WhatsApp / push / e-mail
                                                │    [NOVO]              [NOVO]         [NOVO integr. Meta]
                                                └──► Postgres (config,           
                                                     tenants, laudos, whitelist)  
                                                     [REUSO: schema base]         
```

Leitura em uma frase: **o site tem um gateway burro e resiliente; a nuvem tem um pipeline de streaming que funde trilhas, dispara alertas e alimenta um mapa ao vivo; em volta disso está a casca SaaS comum que você provavelmente já tem.**

---

## 3. Componentes

### 3.1 Edge — Gateway no site **[NOVO, mas simples]**

Um mini-PC (ex.: Raspberry Pi 5 ou industrial fanless) por site, ao lado dos sensores.

- **Função:** ler os sensores (USB/serial/Ethernet conforme o modelo), normalizar cada leitura para um evento padrão, publicar na nuvem via **MQTT sobre TLS**.
- **Resiliência:** buffer local (SQLite ou fila em disco) para não perder detecção se a internet cair; reenvia ao reconectar. Isso é inegociável — presídio e refinaria têm link instável.
- **Segurança:** certificado por dispositivo (mTLS); o gateway só publica, nunca recebe comando de mitigação (reforça o "detection-only" na própria arquitetura).
- **Stack sugerida:** Python (ecossistema de RF/serial é melhor em Python) ou Go (binário único, ótimo para embarcado). Como é isolado, a linguagem aqui não precisa casar com o resto.

**Evento normalizado (contrato entre edge e nuvem) — o coração da interoperabilidade:**
```json
{
  "sensor_id": "uuid",
  "site_id": "uuid",
  "ts": "2026-07-08T14:32:10.512Z",
  "kind": "detection",
  "source": "dji_droneid | remote_id | rf_generic | radar | ptz",
  "drone": {
    "serial": "string|null",
    "make_model": "DJI Mavic 3|null",
    "position": { "lat": 0, "lon": 0, "alt_m": 0 },
    "speed_mps": 0, "heading_deg": 0,
    "rssi": -70
  },
  "pilot": { "lat": 0, "lon": 0 },
  "raw_ref": "ponteiro p/ blob bruto (auditoria)"
}
```
Sensor comercial de terceiro entra no sistema **escrevendo esse mesmo JSON** através de um adapter — é assim que você fica hardware-agnóstico sem tocar no núcleo.

### 3.2 Ingest Service **[NOVO]**

- Recebe MQTT, valida o contrato, autentica o gateway, joga cada evento no **message bus**.
- Ponto único de entrada → fácil de escalar e de auditar.
- **Stack:** Node (NestJS) ou Go. Aqui eu recomendaria **não** usar Rails: é I/O de streaming de alta frequência, terreno onde o modelo de request/response do Rails atrapalha.

### 3.3 Message Bus **[NOVO]**

- **v0:** Redis Streams (simples, você provavelmente já tem Redis para cache/sessão).
- **Escala:** Kafka/Redpanda quando o volume justificar.
- Desacopla ingestão de processamento — se o Fusion cair, nada se perde.

### 3.4 Fusion / Tracker **[NOVO — é o miolo técnico]**

O trabalho intelectual do produto:

- **Deduplicação:** o mesmo drone visto por 3 sensores é *uma* trilha, não três.
- **Tracking:** manter identidade da trilha ao longo do tempo (associação de detecções → mesmo objeto). Começar simples (nearest-neighbor + janela temporal); evoluir para filtro de Kalman quando adicionar radar.
- **Triangulação (tier 2):** combinar RSSI/ângulo de múltiplos sensores direcionais para estimar posição de drones que não emitem GPS próprio.
- **Enriquecimento:** marcar make/model, classificar (drone vs. ruído), e — diferencial BR — consultar o **serviço de autorização** (é FRZ? há SARPAS ativo aqui?) para pôr o selo autorizado/não-autorizado/desconhecido.
- **Saídas:** grava posições na time-series DB; publica "estado de trilha" para o WebSocket Gateway; dispara o Geofence Engine.
- **Stack:** Python (bibliotecas de tracking/filtros maduras) rodando como worker consumindo o bus.

### 3.5 Time-series DB **[NOVO]**

- **TimescaleDB** (extensão do Postgres) — recomendação forte: é Postgres, então **reaproveita seu conhecimento e ferramental de Postgres**, mas com hypertables e retenção automática para as posições de alta frequência.
- Guarda: pontos de trilha, RSSI, telemetria. Retenção configurável por tenant (LGPD).
- Alternativa se preferir separar: InfluxDB. Mas Timescale ganha por não introduzir um banco novo.

### 3.6 Postgres relacional **[REUSO: schema base]**

Config e estado que não é série temporal: tenants, sites, sensores, usuários/papéis, geofences, whitelist/blacklist, incidentes, **laudos** (com hash), assinaturas/billing. Se o `feature-track` já é Postgres, você estende o schema existente. Esboço na seção 6.

### 3.7 Geofence Engine **[NOVO]**

- Avalia cada estado de trilha contra as zonas do tenant (polígonos). Use **PostGIS** (extensão espacial do Postgres — de novo, mesmo banco).
- Regras por zona: horário, severidade, quem notificar, se autorizado-passa-sem-alarme.
- Dispara o Alert Service quando uma regra casa. Debounce para não spammar (um drone circulando não gera 200 alertas).

### 3.8 Alert Service **[NOVO — integrações BR]**

- Canais: **WhatsApp (Meta Cloud API)** — o diferencial de verdade no Brasil —, push (PWA/FCM), e-mail, e link público compartilhável (posição ao vivo para a PM, sem login).
- Templates, escalonamento (se ninguém reconhecer em X min, sobe), e log de entrega (auditoria).

### 3.9 WebSocket Gateway **[NOVO]**

- Empurra estados de trilha para o mapa ao vivo dos navegadores conectados, por tenant/site (isolamento).
- **Stack:** Node (Socket.IO) ou o **ActionCable do Rails** se você já usa Rails — ActionCable resolve bem o v0 e evita um serviço novo. Reavaliar sob carga.

### 3.10 API SaaS + Painel **[REUSO PROVÁVEL — aqui mora o feature-track]**

- **Backend:** o que você já tem (Rails API ou Node). CRUD de sites/sensores/zonas/usuários, config, billing, geração do laudo (busca trilha na Timescale + monta PDF + calcula hash).
- **Frontend:** **React** (reuso do seu ferramental) — PWA para funcionar no celular do vigia sem app nativo.
  - Mapa: **MapLibre GL** (open-source, sem custo de licença por carga como o Google Maps) com camada de FRZs e zonas.
  - Estado em tempo real: cliente WebSocket + store (Zustand/Redux).
  - Design: seguir tokens próprios (não usar defaults genéricos) — mas isso é fase de UI, não de arquitetura.

---

## 4. Onde a stack existente encaixa (o mapa do reuso)

| Capacidade | Camada | Reuso do feature-track? |
|---|---|---|
| Auth, sessão, RBAC | A | **Sim** — não reescrever |
| Multi-tenant / organizações | A | **Sim** (se já existe; senão, é padrão) |
| CRUD (sites, sensores, zonas) | A | **Sim** — mesmo padrão do que você já faz |
| Billing/assinatura | A | **Sim/adaptar** |
| Dashboard, tabelas, filtros (React) | A | **Sim** — componentes reaproveitáveis |
| Notificações in-app | A | **Sim/estender** para WhatsApp |
| Ingest de sensores | B | **Novo** (microserviço à parte) |
| Fusão/tracking | B | **Novo** (worker Python) |
| Time-series | B | **Novo** (Timescale — mas é Postgres) |
| Mapa ao vivo / WebSocket | B | **Parcial** — ActionCable se for Rails |
| Geofence/PostGIS | B | **Novo** (extensão do Postgres existente) |
| Laudo com hash | B | **Novo** (endpoint na API existente) |

**Conclusão prática:** você não joga nada fora. A casca SaaS (provavelmente ~40–50% do esforço de um produto do zero) vem do `feature-track`; o investimento novo concentra-se no pipeline de tempo real (Camada B), que é justamente o seu fosso.

---

## 5. Fluxos críticos

**Detecção → alerta (< 2 s):**
`sensor → gateway (normaliza) → MQTT → Ingest → bus → Fusion (dedup + selo autorização) → Geofence (casa regra) → Alert (WhatsApp) + WebSocket (mapa) → tela do vigia`

**Geração de laudo (evidência):**
`usuário escolhe incidente → API busca trilha na Timescale + eventos + entregas de alerta → monta PDF (trajetória, horários, IDs, mapa) → calcula SHA-256 do conteúdo → grava laudo + hash no Postgres → download`. O hash permite provar em juízo que o documento não foi alterado.

**Sensor de terceiro entrando:**
`sensor comercial → adapter (traduz p/ evento normalizado) → Ingest`. Nenhuma mudança no núcleo.

---

## 6. Esboço de schema (Postgres/PostGIS/Timescale)

```sql
-- Camada A [REUSO/estender]
tenants(id, nome, plano, criado_em)
users(id, tenant_id, nome, email, papel, ...)        -- papel: admin|operador|leitor
sites(id, tenant_id, nome, lat, lon, timezone)
subscriptions(id, tenant_id, tier, status, ...)

-- Camada B [NOVO]
sensors(id, site_id, tipo, modelo, source, status, ultima_leitura)
geofences(id, site_id, nome, geom GEOGRAPHY(POLYGON), severidade, regras JSONB)
watchlist(id, tenant_id, tipo, drone_serial, nota, autor_id, criado_em)  -- tipo: white|black
incidents(id, site_id, track_id, inicio, fim, severidade_max, status, autorizado ENUM)
alerts(id, incident_id, canal, destino, enviado_em, status_entrega)
reports(id, incident_id, gerado_por, gerado_em, pdf_url, sha256)          -- evidência
audit_log(id, tenant_id, user_id, acao, alvo, ts)                         -- LGPD

-- Time-series [NOVO: hypertable Timescale]
track_points(ts, track_id, site_id, lat, lon, alt_m, speed_mps, heading, rssi, pilot_lat, pilot_lon)
  -- hypertable particionada por tempo; retenção por política/tenant
```

---

## 7. Decisões de stack — recomendação

| Camada | Recomendação v0 | Por quê |
|---|---|---|
| Casca SaaS (API + painel) | **O que o feature-track já usa** (Rails ou Node) + **React PWA** | Não reescrever commodity; aproveitar seu ferramental |
| Ingest | Node (NestJS) ou Go | Streaming de alta frequência ≠ Rails |
| Fusion/Tracker | Python worker | Bibliotecas de tracking/filtros |
| Bus | Redis Streams → Kafka | Começar leve com o Redis que já existe |
| Time-series | **TimescaleDB** | É Postgres; retenção nativa |
| Espacial | **PostGIS** | É Postgres; geofence robusto |
| Mapa | **MapLibre GL** | Open-source, sem custo por carga |
| WebSocket | ActionCable (se Rails) ou Socket.IO | Reuso se possível |
| Alertas | Meta WhatsApp Cloud API + FCM | WhatsApp é o canal BR |
| Edge | Python/Go em mini-PC + MQTT/TLS | Ecossistema RF + resiliência |
| Deploy | Contêineres; nuvem BR (dado sensível) | Latência + LGPD/soberania de dados |

Nota de infra: por lidar com dado sensível de segurança e piloto (LGPD), avalie hospedar em região brasileira (AWS/GCP têm SP) ou provedor nacional; alguns contratos B2G exigem dado em território nacional.

---

## 8. Faseamento técnico (casado com o roadmap do plano)

- **v0 (mês 0–3):** 1 sensor passivo → gateway → ingest → bus → fusion (dedup simples + FRZ embutida) → geofence → alerta WhatsApp + mapa ao vivo. Um tenant, um site. Prova o requisito < 2 s e o critério de detecção de campo.
- **v1 (mês 4–7):** multi-tenant/multi-site (reuso da casca), watchlist, laudo com hash, papéis, modo evento.
- **v2 (mês 8–14):** triangulação (RF direcional + Kalman), analytics (queries Timescale), API/webhooks, PTZ/VMS, ADS-B, correlação SARPAS assistida.
- **v3 (ano 2):** rede nacional (busca cross-tenant), radar (novo adapter + fusão), 24/7, credenciamento USS/BR-UTM (Network Remote ID ASTM F3411 — aqui a arquitetura de eventos já está pronta para publicar/consumir no padrão).

---

## 9. Riscos técnicos

| Risco | Mitigação arquitetural |
|---|---|
| Protocolo DJI muda/criptografa | Adapters isolam o parsing; suporte a sensor de terceiro via mesmo contrato desde o v1 |
| Volume de série temporal | Timescale + retenção agressiva por tenant; agregados contínuos para analytics |
| Latência do alerta | Stream fim-a-fim (sem polling); WhatsApp assíncrono não bloqueia o WebSocket |
| Link instável no site | Buffer offline no gateway; reenvio idempotente |
| Falso positivo (pássaro/ruído) | Classificação no Fusion; verificação humana no tier 3; debounce no geofence |
| Integridade da evidência | Hash SHA-256 + carimbo de tempo; tabela append-only + audit_log |

---

## 10. Próximos passos técnicos (o que eu preciso de você)

1. **Me passe a stack do `feature-track`** (upload da pasta ou do `package.json`/`Gemfile`) → eu reescrevo as seções 4 e 7 para casar exatamente, e já te entrego o esboço de como plugar a Camada B no que existe.
2. Decidir o **primeiro sensor** do v0 (próprio vs. comercial) — isso define o primeiro adapter.
3. Confirmar **nuvem/região** (impacta LGPD e B2G).

*Documento de trabalho. As recomendações de stack assumem Rails/React pelo seu histórico no GitHub; confirme e eu ajusto.*
