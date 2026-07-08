# Relatório de Segurança — Sentinela (MVP de detecção de drones)

**Data:** 08/07/2026 · Auditoria defensiva do código-fonte (API NestJS, serviços, painel Next.js, infra Docker).
Este documento **mapeia** as vulnerabilidades. Só **1 item foi corrigido** até agora (o crítico do JWT, a pedido); o restante está registrado como pendência priorizada, **nada mais foi alterado**.

> **Contexto honesto:** isto é um MVP/demo, com dados simulados e rodando em `localhost`. Vários itens são aceitáveis para uma demonstração local, mas **viram bloqueadores antes de qualquer deploy real** (produção, piloto em cliente, internet). A coluna "quando corrigir" reflete isso.

---

## ✅ Já corrigido

### JWT com segredo fraco/padrão *(era Crítico — C1/C2)*
- **O que era:** API e ws-gateway caíam num segredo público (`dev-secret`) quando `JWT_SECRET` não era definido, e o compose usava outro default (`dev-secret-trocar`). Qualquer pessoa forjaria um token de **admin de qualquer tenant**. O ws-gateway ainda não fixava o algoritmo no `verify`.
- **Correção aplicada (08/07/2026):**
  - `api/src/auth/auth.module.ts` e `strategies/jwt.strategy.ts`: `configService.getOrThrow('JWT_SECRET')` — **sem fallback**, falha no boot se ausente.
  - `services/ws-gateway/src/index.js`: exige `JWT_SECRET` (encerra se faltar) e fixa `algorithms: ['HS256']` no `verify`.
  - `docker-compose.yml`: `JWT_SECRET` agora é **obrigatório** (`${JWT_SECRET:?...}` — compose falha com mensagem clara se não houver).
  - `.env`: gerado um segredo forte com `openssl rand -hex 32`.
- **Verificado:** login legítimo → 200; token forjado com `dev-secret` → **401** (antes viraria admin).
- **Direção futura (recomendada):** migrar para **Auth0** (RS256 + JWKS), como no `feature-track`/`entre-nos` — elimina o segredo compartilhado de vez. Ao migrar, validar `audience`/`issuer` e manter algoritmo fixo.

---

## 🔴 Pendências CRÍTICAS (corrigir antes de sair do localhost)

### C3 — SSRF via URL de webhook  *(pedido para tratar no futuro)*
`services/alerts/src/index.js:148` faz `fetch(hook.url)` para uma URL cadastrada pelo usuário; o DTO valida com `@IsUrl({require_tld:false})`, o que permite `http://169.254.169.254/...` (metadados de nuvem), `http://localhost:6379`, hosts internos.
- **Risco:** um usuário autenticado transforma o servidor em proxy para varrer/atacar a rede interna e roubar credenciais da instância de nuvem.
- **Correção:** exigir `https:`; resolver o DNS e **bloquear faixas privadas/reservadas** (127/8, 10/8, 172.16/12, 192.168/16, 169.254/16, ::1, fc00::/7) no cadastro **e** no envio (anti DNS-rebinding); `redirect:'manual'`. Mesma proteção vale para `csv_url` do import SISANT (M3) e as URLs do decea-sync (M9).

### C4 — MQTT anônimo + `site_id` não amarrado ao tópico
`infra/mosquitto/mosquitto.conf` tem `allow_anonymous true` (porta `1883` publicada no host) e o ingest confia no `event.site_id` do payload (`services/ingest/src/index.js`).
- **Risco:** qualquer um com acesso ao broker injeta detecções falsas (satura o operador / mascara uma intrusão real) ou lê toda a telemetria.
- **Correção:** autenticação no broker (usuário+senha por dispositivo com ACL de tópico, idealmente mTLS + TLS); no ingest, rejeitar quando `event.site_id` ≠ o `<X>` do tópico `sites/<X>/detections`; não publicar a porta 1883.

### C5 — Porta UDP 5005 (adapter genérico) aberta em `0.0.0.0` sem autenticação
`edge/gateway/adapters/generic_json.py` faz bind em `0.0.0.0:5005` (publicada no compose) e joga o JSON direto no bus.
- **Risco:** datagramas UDP forjados (IP falsificável) injetam trilhas/ADS-B falsas com o `site_id` correto.
- **Correção:** bind em interface interna/`127.0.0.1`, allowlist de origem + HMAC por datagrama, validação de schema.

### C6 — Postgres com senha padrão + porta exposta
`docker-compose.yml`: `POSTGRES_PASSWORD: postgres` e porta `5436:5432` no host; `DATABASE_URL` com `postgres:postgres`.
- **Risco:** com a porta exposta, `postgres/postgres` dá acesso total ao banco (hashes de senha, incidentes, tudo).
- **Correção:** senha forte via secret (não literal no compose), **não publicar a porta**, usuário de aplicação com privilégio mínimo (não superuser).

---

## 🟠 Pendências ALTAS

### A3 — CORS/Origin totalmente aberto  *(pedido para tratar no futuro)*
`api/src/main.ts:37` `enableCors({ origin: true })` e `services/ws-gateway/src/index.js:20` `cors:{origin:'*'}`.
- **Hoje** o risco é atenuado porque o token vai em header (não cookie), mas qualquer site pode chamar os serviços; e **se um dia o token virar cookie, isso vira CSRF/roubo de dados completo**.
- **Correção:** allowlist explícita de origens (`PUBLIC_BASE_URL` + domínios do painel); validar `Origin` no handshake do WebSocket; nunca combinar `origin:true` com `credentials:true`.

### A1 — `/api/network/search` vaza dados agregados/histórico entre tenants
`api/src/network/network.service.ts`: a anonimização cobre só o **nome** do site, mas retorna contagens, `MIN/MAX` de datas e a lista de ocorrências (data, autorizado, método) de voos em sites de **outros clientes**. Rota exige só `@Auth()`.
- **Risco:** um cliente enumera seriais e infere a atividade operacional de concorrentes.
- **Correção:** retornar só o agregado do próprio tenant + um booleano "visto em outras redes", sem timestamps/contagens finas de terceiros.

### A2 — Link público (share) não revalida expiração nem permite revogação
`services/ws-gateway/src/index.js`: o token é checado só no handshake; a sessão continua recebendo posição ao vivo após expirar. Sem revogação. (Entropia do token OK: 128 bits.)
- **Correção:** timer no socket para desconectar em `expira_em`; suportar revogação (apagar de `share_tokens` derruba a conexão); TTL menor.

### A4 — Validação de entrada frouxa no ingest
`services/ingest/src/index.js`: só checa presença de campos e faixa de lat/lon; não valida UUID/tamanho/profundidade e repassa o objeto cru ao bus.
- **Correção:** validar UUID, limites de tamanho, allowlist de `source`/`kind`, reserializar só campos conhecidos.

### A5 — Dependências com vulnerabilidades conhecidas (`npm audit`)
- **web:** `next@16.1.6` — advisories de request smuggling, bypass de CSRF em Server Actions, XSS, SSRF em upgrade de WebSocket, DoS. `postcss` (transitivo) moderate.
- **api:** `multer` (via `@nestjs/platform-express`) — DoS; `@hono/node-server` (dev tooling do Prisma) moderate.
- **Correção:** `npm audit fix` (api) e atualizar `next` com teste de regressão.

### A6 — Faltam headers de segurança / CSP no painel
`web/next.config.ts` não define `headers()`; faltam `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`.
- **Risco:** clickjacking na `/share` (iframe malicioso), e qualquer XSS teria exfiltração irrestrita do token.
- **Correção:** `async headers()` no Next com CSP restritiva (self + hosts de mapa), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`; TLS via reverse proxy.

---

## 🟡 Pendências MÉDIAS

- **M1 — Sem rate limiting no `/api/auth/login`** (nem `helmet` na API): força-bruta de senha sem lockout. → `@nestjs/throttler` por IP+email, lockout progressivo, `helmet` global.
- **M2 — JWT sem revalidação no banco nem revogação** (`jwt.strategy.ts` retorna o payload direto): usuário deletado/rebaixado segue válido por até 12h. → checar usuário/papel (cache curto) ou lista de revogação; TTL menor + refresh.
- **M3 — SSRF admin-only via `csv_url`** no import SISANT (`sisant.service.ts`). → mesma proteção de IP interno do C3.
- **M4 — PII do piloto (lat/lon) — LGPD:** retornada em replay/laudo, persistida em `track_points`, gravada em claro na mensagem do alerta, bufferizada **sem cifra** no SQLite de borda (`edge/gateway/buffer.py`), e telefone/e-mail logados em stdout (`alerts`). → minimizar/segregar, política de retenção, cifrar o buffer de borda, mascarar destinos no log, TLS no transporte.
- **M5 — Segredos AISWEB na query string** (`decea-sync`): em erro, a URL completa (com `apiKey/apiPass`) cai no log e na coluna `decea_sync_log.detalhe`. → usar header (como o SARPAS já faz com Bearer), redigir antes de logar.
- **M6 — ws-gateway confia no bus Redis sem validar schema** (usa `msg.type`/`msg.site_id` crus). → allowlist de `type`, validar UUID.
- **M7 — `event.ts` do dispositivo controla o status "online"** do sensor (`ingest`): timestamp no futuro deixa sensor "online" para sempre, cegando o operador. → usar horário de recepção do servidor.
- **M8 — `uss-mock` sem auth e bind em todas as interfaces:** padrão sem-auth tende a ser herdado pelo USS real. → bind em `127.0.0.1`, API-key, prever `Authorization` no adapter.
- **M9 — SSRF por configuração no `decea-sync`** (`DECEA_WFS_URL`/`SARPAS_API_URL`/`BRUTM_URL` sem allowlist/HTTPS). → allowlist de host + bloqueio de IP interno.

---

## 🟢 Pendências BAIXAS

- **B1 — `ValidationPipe` sem `forbidNonWhitelisted`** (`api/src/main.ts`): campos extras são removidos silenciosamente em vez de rejeitados. → adicionar a flag.
- **B2 — Senha demo `demo1234` no seed** (`db/init/002_seed.sql`) e bcrypt cost 10: ok para demo, perigoso se sobreviver em produção. → não semear credenciais fixas em prod; forçar troca no 1º login; cost 12.
- **B3 — Buffer SQLite de borda sem teto** (`edge/gateway/buffer.py`): flood UDP (C5) pode encher o disco (DoS). → limite de linhas/tamanho.
- **B4 — Redis sem senha** (não exposto hoje, ok na rede interna; adicionar auth se um dia expuser).
- **B5 — Dockerfiles rodam como root** e os serviços menores usam `npm install` sem lockfile. → `USER` não-privilegiado; commitar `package-lock.json` e usar `npm ci`.
- **B6 — Swagger `/api/docs` exposto sem auth** (`api/src/main.ts`): revela todos os endpoints/esquemas. → desabilitar em produção ou proteger.
- **B7 — MapTiler key (`NEXT_PUBLIC_*`) embutida no bundle** — é pública por design, mas **restrinja por domínio** no painel MapTiler.

---

## ✅ Pontos positivos (o que já está certo)

- **Sem SQL injection:** todo SQL cru usa `Prisma.sql`/tagged templates parametrizados (inclusive `ST_GeomFromGeoJSON` e o `days` do analytics, clampado 1–90).
- **Isolamento multi-tenant correto** nas rotas com `:id` (incidents, geofences, watchlist, sarpas, reports, notifications) via `WHERE tenant_id`/`ownIncident`/`ownSite` — **não foi encontrado IDOR**.
- **Todas as rotas mutantes têm `@Auth`/`@Auth(admin|operador)`**; o único endpoint público é `/api/public/share/:token`, por design.
- **Webhooks assinados com HMAC-SHA256**; o secret nunca é exposto por inteiro em GET; o share token tem 128 bits de entropia.
- **React escapa a saída** (nomes de zona, notas, callsign, operador SISANT) — sem XSS por esse caminho.
- **`.env` está no `.gitignore`** e não é versionado (só o `.env.example`).

---

## Ordem sugerida de correção
1. **Antes de qualquer deploy não-local:** C3, C4, C5, C6 + A3 (CORS) + A6 (headers/CSP).
2. **Endurecimento:** A1, A2, A4, A5 (deps), M1 (rate limit), M2 (revogação de token).
3. **LGPD/operacional:** M4 (PII do piloto), M5, M7.
4. **Higiene:** M6, M8, M9, B1–B7.
5. **Estratégico:** migrar auth para **Auth0** (fecha C1 de forma definitiva e alinha com a stack da casa).

*Histórico: v1 (08/07/2026) — auditoria inicial; JWT (C1/C2) corrigido e verificado.*
