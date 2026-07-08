# Sentinela — MVP de Monitoramento de Espaço Aéreo (detecção de drones)

Implementação do MVP descrito em `arquitetura-mvp-drones.md` / `plano-de-negocios-monitoramento-drones.md`:
plataforma **detection-only** (100% passiva — nunca interfere na aeronave) que detecta drones
sobre um perímetro, funde trilhas de múltiplos sensores, aplica o selo
**autorizado / não autorizado / desconhecido** (watchlist + FRZs embutidas da ICA 100-40),
alerta por WhatsApp/e-mail/link público e gera laudo-evidência em PDF com hash SHA-256.

## Subir tudo

```bash
docker compose up --build
```

- **Painel**: http://localhost:3000 — login `admin@demo.com` / `demo1234` (há também `operador@demo.com`)
- **API**: http://localhost:8080 (`/health`)
- Um **simulador de voos** roda dentro do gateway de borda: alterna um drone
  intruso (blacklist, invade a zona de tancagem) e um drone de inspeção
  (whitelist, ronda sem alarme). Em ~30 s o primeiro incidente aparece.

## Arquitetura (o que roda onde)

```
edge/gateway      Python  — adapters de sensor (sim DJI DroneID + JSON genérico UDP :5005),
                            buffer offline SQLite, publica MQTT (contrato da seção 3.1)
services/ingest   Node    — MQTT → validação → Redis Streams (bus)
services/fusion   Python  — dedup/tracking, selo de autorização (watchlist > SARPAS[stub] > FRZ),
                            geofence com debounce, incidentes, Timescale, pub/sub p/ mapa
services/alerts   Node    — WhatsApp (Meta Cloud API), e-mail SMTP, link público; log de entrega
services/ws-gateway Node  — Socket.IO por tenant/site + share tokens (link p/ PM sem login)
api               NestJS  — Prisma, JWT + @Auth()/guards, RBAC, CRUD, replay, laudo PDF + SHA-256,
                            audit log (LGPD), Swagger em /api/docs
web               Next.js — App Router + Jotai + React Query + Tailwind: mapa ao vivo (MapLibre),
                            replay, zonas, watchlist, /share/[token] (PWA)
db                TimescaleDB + PostGIS — schema da seção 6 + hypertable track_points (retenção 30d)
```

A **Camada A** (api + web) segue as convenções dos projetos `feature-track` e `entre-nos`
(NestJS 11 + Prisma no backend; Next.js + Jotai + TanStack Query + Tailwind 4 no frontend,
com `apiFetch`/`publicFetch` e `designSystem/`), trocando apenas Auth0 por JWT local no MVP.
A **Camada B** (pipeline de tempo real) é nova, como previsto no doc de arquitetura.

Fluxo crítico (< 2 s): `sensor → gateway → MQTT → ingest → Redis Streams → fusion → geofence → alerta + WebSocket → tela`.

## Alertas reais (opcional)

Sem credenciais, os alertas são registrados como `simulado` (aparecem no painel).
Para envio real, copie `.env.example` para `.env` e preencha `WHATSAPP_*` (Meta
Cloud API) e/ou `SMTP_*`, depois `docker compose up -d alerts`.

## Sensor de terceiro (hardware-agnóstico)

Envie o evento normalizado por UDP para o gateway — nada muda no núcleo:

```bash
echo '{"sensor_id":"44444444-4444-4444-4444-444444444441","site_id":"33333333-3333-3333-3333-333333333333","kind":"detection","source":"remote_id","drone":{"serial":"RID-TESTE-1","make_model":"Autel Evo","position":{"lat":-22.7228,"lon":-47.1352,"alt_m":90},"speed_mps":8,"heading_deg":120,"rssi":-62},"pilot":null,"raw_ref":null}' | nc -u -w1 localhost 5005
```

## Desenvolvimento local (sem rebuild de imagem)

Infra no Docker, serviços na mão:

```bash
docker compose up -d db redis mosquitto
(cd services/ingest && npm i && DATABASE_URL=postgres://postgres:postgres@localhost:5436/drones npm start)
# idem para os demais serviços
# api: cd api && npm i && npx prisma generate && npm run start:dev
# web: cd web && npm i && npm run dev   (NEXT_PUBLIC_API_URL/WS_URL apontam p/ :8080 e :8081)
```

## Features v2/v3 incluídas (software)

- **Triangulação RF direcional + filtro de Kalman**: drones "dark" (sem GPS no protocolo)
  são localizados pela interseção de azimutes de 2+ sensores direcionais; trilha marcada
  `triangulacao` com estimativa de precisão (±m) no mapa.
- **Radar** (adapter simulado): detecção com posição e sem identidade — associação
  nearest-neighbor no Fusion.
- **ADS-B**: tráfego tripulado (helicóptero simulado) no mesmo mapa, sem gerar alertas.
- **Correlação SARPAS assistida**: cadastre a autorização (serial + área + janela) em
  Config → detecções que casam ganham selo *Autorizado*.
- **Analytics** (`/analytics`): voos/dia, horários de pico, zonas mais violadas,
  reincidentes, altitudes, método de detecção (queries Timescale).
- **Webhooks** (`/config`): POST assinado com HMAC-SHA256 (`X-Sentinela-Signature`)
  nos eventos `incident.aberto` e `alerta.enviado` — integração com alarme central.
- **Rede nacional (v3)** (`/rede`): busca de um serial em toda a base multi-tenant,
  com sites de outros clientes anonimizados — o efeito de rede do plano de negócios.

## O que segue de fora (exige hardware/operação/credenciamento)

PTZ/VMS físico, SOC 24/7, radar real homologado, credenciamento USS/BR-UTM
(Network Remote ID ASTM F3411) e billing.

> **Nota legal (do plano de negócios):** o produto detecta, alerta e documenta.
> Jamais oferece mitigação ativa (jamming/spoofing/abate) — crime para entes
> privados no Brasil (Lei 9.472/97; Res. Anatel 760).
