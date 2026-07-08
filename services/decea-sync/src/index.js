// DECEA Sync — sincroniza dados oficiais do DECEA para o banco do Sentinela.
//
// Fontes REAIS (exigem credenciais, pedidas em aisweb.decea.mil.br / decea.mil.br):
//   - FRZ permanentes: AISWEB GeoServer WFS (GET com outputFormat=application/json
//     → GeoJSON FeatureCollection). Configurado via DECEA_WFS_URL.
//   - NOTAM (restrições temporárias): API AISWEB de NOTAM, base
//     https://aisweb.decea.mil.br/api/ , autenticada por AISWEB_API_KEY/AISWEB_API_PASS.
//   - SARPAS (planos de voo autorizados): SARPAS NG API, via SARPAS_API_URL/SARPAS_API_TOKEN.
//
// Sem credenciais, cada sub-sync cai no SNAPSHOT local (snapshots/*.json|geojson) —
// esse é o modo OFFLINE de demonstração. Uma falha numa fonte não derruba o worker:
// cada ciclo é tolerante a erro e registra o resultado em decea_sync_log.
//
// Ciclo: roda ao iniciar, a cada DECEA_SYNC_INTERVAL_S (default 3600) e sob demanda
// quando chega 'run' no canal Redis 'decea:sync'.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Redis from 'ioredis';
import pg from 'pg';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/drones';
const SYNC_INTERVAL_S = Number(process.env.DECEA_SYNC_INTERVAL_S || 3600);

const DECEA_WFS_URL = (process.env.DECEA_WFS_URL || '').trim();
const AISWEB_API_KEY = (process.env.AISWEB_API_KEY || '').trim();
const AISWEB_API_PASS = (process.env.AISWEB_API_PASS || '').trim();
const AISWEB_BASE = 'https://aisweb.decea.mil.br/api/';
const SARPAS_API_URL = (process.env.SARPAS_API_URL || '').trim();
const SARPAS_API_TOKEN = (process.env.SARPAS_API_TOKEN || '').trim();

const DEFAULT_TENANT = '11111111-1111-1111-1111-111111111111';
const SYNC_CHANNEL = 'decea:sync';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SNAP_DIR = path.join(__dirname, '..', 'snapshots');

const db = new pg.Pool({ connectionString: DATABASE_URL });

function loadSnapshot(name) {
  return JSON.parse(fs.readFileSync(path.join(SNAP_DIR, name), 'utf8'));
}

async function logSync(tipo, fonte, itens, status, detalhe) {
  try {
    await db.query(
      `INSERT INTO decea_sync_log (tipo, fonte, itens, status, detalhe) VALUES ($1,$2,$3,$4,$5)`,
      [tipo, fonte, itens, status, detalhe]);
  } catch (e) {
    console.error('[decea-sync] falha ao gravar decea_sync_log:', e.message);
  }
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
  return res.json();
}

// GeoJSON Polygon a partir de um ring [[lon,lat],...] — devolve WKT p/ ST_GeomFromText.
function ringToWkt(ring) {
  const pts = ring.map(([lon, lat]) => `${lon} ${lat}`).join(', ');
  return `POLYGON((${pts}))`;
}

// Aproxima um círculo (center + raio) por um polígono de ~16 vértices.
function circleToWkt(lat, lon, radiusM, vertices = 16) {
  const R = 6378137.0;
  const pts = [];
  for (let i = 0; i <= vertices; i++) {
    const ang = (2 * Math.PI * i) / vertices;
    const dLat = (radiusM * Math.cos(ang)) / R;
    const dLon = (radiusM * Math.sin(ang)) / (R * Math.cos((lat * Math.PI) / 180));
    const plat = lat + (dLat * 180) / Math.PI;
    const plon = lon + (dLon * 180) / Math.PI;
    pts.push(`${plon} ${plat}`);
  }
  return `POLYGON((${pts.join(', ')}))`;
}

// ---------- FRZ permanentes (WFS ou snapshot) ----------

async function syncFrz() {
  let features;
  let fonte; // 'wfs' | 'snapshot'
  let origem; // valor gravado em frz_zones.fonte
  if (DECEA_WFS_URL) {
    try {
      const fc = await fetchJson(DECEA_WFS_URL, { 'User-Agent': 'sentinela-decea-sync' });
      features = fc.features || [];
      fonte = 'wfs';
      origem = 'AISWEB WFS';
    } catch (e) {
      console.error('[decea-sync] WFS falhou, usando snapshot:', e.message);
      await logSync('frz', 'wfs', 0, 'erro', e.message);
      features = null;
    }
  }
  if (!features) {
    const fc = loadSnapshot('frz.geojson');
    features = fc.features || [];
    fonte = 'snapshot';
    origem = 'AISWEB WFS';
    console.log('[decea-sync] FRZ: usando snapshot offline (snapshots/frz.geojson)');
  }

  let n = 0;
  for (const f of features) {
    const props = f.properties || {};
    const nome = props.nome || props.name || props.NOME || 'FRZ sem nome';
    const categoria = props.categoria || props.category || 'outra';
    const geom = f.geometry;
    if (!geom || geom.type !== 'Polygon' || !geom.coordinates?.[0]) continue;
    const wkt = ringToWkt(geom.coordinates[0]);
    // dedupe por nome+fonte (permanentes; temporaria=false). Sem UNIQUE na tabela,
    // fazemos UPDATE e, se nada casar, INSERT.
    const upd = await db.query(
      `UPDATE frz_zones SET categoria = $2, geom = ST_GeomFromText($3, 4326)::geography,
                            temporaria = false, atualizado_em = now()
         WHERE nome = $1 AND fonte = $4`,
      [nome, categoria, wkt, origem]);
    if (upd.rowCount === 0) {
      await db.query(
        `INSERT INTO frz_zones (nome, categoria, geom, fonte, temporaria, atualizado_em)
           VALUES ($1, $2, ST_GeomFromText($3, 4326)::geography, $4, false, now())`,
        [nome, categoria, wkt, origem]);
    }
    n++;
  }
  await logSync('frz', fonte, n, 'ok', `${n} FRZ permanentes (${origem})`);
  console.log(`[decea-sync] FRZ: ${n} zonas permanentes sincronizadas (fonte=${fonte})`);
  return n;
}

// ---------- NOTAM → FRZ temporárias (AISWEB ou snapshot) ----------

async function syncNotam() {
  let notams;
  let fonte; // 'aisweb' | 'snapshot'
  const now = Date.now();

  if (AISWEB_API_KEY && AISWEB_API_PASS) {
    try {
      const url = `${AISWEB_BASE}?apiKey=${encodeURIComponent(AISWEB_API_KEY)}` +
                  `&apiPass=${encodeURIComponent(AISWEB_API_PASS)}&area=notam`;
      const payload = await fetchJson(url, { 'User-Agent': 'sentinela-decea-sync' });
      // A resposta real da AISWEB precisa de mapeamento específico (fora do escopo da demo).
      notams = (payload.notams || payload.items || []).map((it) => ({
        id: it.id || it.numero,
        descricao: it.descricao || it.text || '',
        center: { lat: Number(it.lat), lon: Number(it.lon) },
        radius_m: Number(it.radius_m || it.raio || 2000),
        inicio: it.inicio ? new Date(it.inicio) : new Date(now),
        fim: it.fim ? new Date(it.fim) : new Date(now + 6 * 3600e3),
      }));
      fonte = 'aisweb';
    } catch (e) {
      console.error('[decea-sync] AISWEB NOTAM falhou, usando snapshot:', e.message);
      await logSync('notam', 'aisweb', 0, 'erro', e.message);
      notams = null;
    }
  }
  if (!notams) {
    const snap = loadSnapshot('notam.json');
    notams = (snap.notams || []).map((it) => ({
      id: it.id,
      descricao: it.descricao,
      center: it.center,
      radius_m: it.radius_m,
      inicio: new Date(now + (it.inicio_offset_h || 0) * 3600e3),
      fim: new Date(now + (it.fim_offset_h || 6) * 3600e3),
    }));
    fonte = 'snapshot';
    console.log('[decea-sync] NOTAM: usando snapshot offline (snapshots/notam.json)');
  }

  // expira NOTAMs vencidos antes de reinserir os vigentes
  const expired = await db.query(
    `DELETE FROM frz_zones WHERE temporaria = true AND fim IS NOT NULL AND fim < now()`);
  if (expired.rowCount) console.log(`[decea-sync] NOTAM: ${expired.rowCount} FRZ temporárias vencidas removidas`);

  let n = 0;
  for (const nt of notams) {
    if (!nt.id || !nt.center || nt.center.lat == null || nt.center.lon == null) continue;
    const wkt = circleToWkt(nt.center.lat, nt.center.lon, nt.radius_m || 2000, 16);
    const nome = `NOTAM ${nt.id}`;
    // UPSERT dedupe por notam_id (temporaria=true)
    const upd = await db.query(
      `UPDATE frz_zones
          SET nome = $2, categoria = 'notam', geom = ST_GeomFromText($3, 4326)::geography,
              fonte = 'AISWEB NOTAM', temporaria = true, notam_id = $1,
              inicio = $4, fim = $5, atualizado_em = now()
        WHERE notam_id = $1`,
      [nt.id, nome, wkt, nt.inicio, nt.fim]);
    if (upd.rowCount === 0) {
      await db.query(
        `INSERT INTO frz_zones (nome, categoria, geom, fonte, temporaria, notam_id, inicio, fim, atualizado_em)
           VALUES ($1, 'notam', ST_GeomFromText($2, 4326)::geography, 'AISWEB NOTAM', true, $3, $4, $5, now())`,
        [nome, wkt, nt.id, nt.inicio, nt.fim]);
    }
    n++;
  }
  await logSync('notam', fonte, n, 'ok', `${n} NOTAM → FRZ temporárias`);
  console.log(`[decea-sync] NOTAM: ${n} restrições temporárias sincronizadas (fonte=${fonte})`);
  return n;
}

// ---------- SARPAS (API ou snapshot) ----------

async function syncSarpas() {
  let auths;
  let fonte; // 'sarpas_api' | 'snapshot'
  let tenantId = DEFAULT_TENANT;
  const now = Date.now();

  if (SARPAS_API_URL && SARPAS_API_TOKEN) {
    try {
      const payload = await fetchJson(SARPAS_API_URL, {
        'User-Agent': 'sentinela-decea-sync',
        Authorization: `Bearer ${SARPAS_API_TOKEN}`,
      });
      auths = (payload.authorizations || payload.planos || []).map((a) => ({
        drone_serial: a.drone_serial || a.serial,
        codigo_sarpas: a.codigo_sarpas || a.codigo,
        descricao: a.descricao || '',
        centro_lat: Number(a.centro_lat ?? a.lat),
        centro_lon: Number(a.centro_lon ?? a.lon),
        raio_m: Number(a.raio_m || 2000),
        inicio: a.inicio ? new Date(a.inicio) : new Date(now),
        fim: a.fim ? new Date(a.fim) : new Date(now + 6 * 3600e3),
      }));
      fonte = 'sarpas_api';
    } catch (e) {
      console.error('[decea-sync] SARPAS API falhou, usando snapshot:', e.message);
      await logSync('sarpas', 'sarpas_api', 0, 'erro', e.message);
      auths = null;
    }
  }
  if (!auths) {
    const snap = loadSnapshot('sarpas.json');
    tenantId = snap.tenant_id || DEFAULT_TENANT;
    auths = (snap.authorizations || []).map((a) => ({
      drone_serial: a.drone_serial,
      codigo_sarpas: a.codigo_sarpas,
      descricao: a.descricao,
      centro_lat: a.centro_lat,
      centro_lon: a.centro_lon,
      raio_m: a.raio_m,
      inicio: new Date(now + (a.inicio_offset_h || 0) * 3600e3),
      fim: new Date(now + (a.fim_offset_h || 6) * 3600e3),
    }));
    fonte = 'snapshot';
    console.log('[decea-sync] SARPAS: usando snapshot offline (snapshots/sarpas.json)');
  }

  let n = 0;
  for (const a of auths) {
    if (!a.drone_serial || a.centro_lat == null || a.centro_lon == null) continue;
    // dedupe por (tenant, serial, codigo): atualiza janela/área da autorização vigente
    const upd = await db.query(
      `UPDATE sarpas_authorizations
          SET descricao = $3, centro_lat = $5, centro_lon = $6, raio_m = $7, inicio = $8, fim = $9
        WHERE tenant_id = $1 AND drone_serial = $2 AND codigo_sarpas IS NOT DISTINCT FROM $4`,
      [tenantId, a.drone_serial, a.descricao, a.codigo_sarpas || null,
       a.centro_lat, a.centro_lon, a.raio_m, a.inicio, a.fim]);
    if (upd.rowCount === 0) {
      await db.query(
        `INSERT INTO sarpas_authorizations
           (tenant_id, drone_serial, descricao, codigo_sarpas, centro_lat, centro_lon, raio_m, inicio, fim)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [tenantId, a.drone_serial, a.descricao, a.codigo_sarpas || null,
         a.centro_lat, a.centro_lon, a.raio_m, a.inicio, a.fim]);
    }
    n++;
  }
  await logSync('sarpas', fonte, n, 'ok', `${n} autorizações SARPAS`);
  console.log(`[decea-sync] SARPAS: ${n} autorizações sincronizadas (fonte=${fonte})`);
  return n;
}

async function runCycle() {
  console.log('[decea-sync] iniciando ciclo de sincronização…');
  for (const [nome, fn] of [['FRZ', syncFrz], ['NOTAM', syncNotam], ['SARPAS', syncSarpas]]) {
    try {
      await fn();
    } catch (e) { // tolerante a falha: uma fonte não derruba o worker
      console.error(`[decea-sync] sub-sync ${nome} falhou:`, e.message);
      await logSync(nome.toLowerCase(), 'snapshot', 0, 'erro', e.message);
    }
  }
  console.log('[decea-sync] ciclo concluído.');
}

async function main() {
  console.log(`[decea-sync] worker iniciado (intervalo ${SYNC_INTERVAL_S}s). ` +
    `Modo: WFS=${DECEA_WFS_URL ? 'on' : 'snapshot'} ` +
    `NOTAM=${AISWEB_API_KEY ? 'aisweb' : 'snapshot'} ` +
    `SARPAS=${SARPAS_API_URL ? 'api' : 'snapshot'}`);

  // canal sob demanda: 'run' dispara um ciclo na hora
  const sub = new Redis(REDIS_URL);
  sub.subscribe(SYNC_CHANNEL, (err) => {
    if (err) console.error('[decea-sync] falha ao assinar', SYNC_CHANNEL, err.message);
    else console.log(`[decea-sync] assinando canal Redis '${SYNC_CHANNEL}' (envie 'run' p/ sincronizar sob demanda)`);
  });
  let running = false;
  const runGuarded = async () => {
    if (running) { console.log('[decea-sync] ciclo já em andamento, ignorando trigger'); return; }
    running = true;
    try { await runCycle(); } finally { running = false; }
  };
  sub.on('message', (ch, msg) => {
    if (ch === SYNC_CHANNEL && msg === 'run') {
      console.log('[decea-sync] sync sob demanda recebido via Redis');
      runGuarded();
    }
  });

  await runGuarded(); // ciclo inicial
  setInterval(runGuarded, SYNC_INTERVAL_S * 1000);
}

main().catch((e) => { console.error('[decea-sync] fatal:', e); process.exit(1); });
