// Ingest Service — ponto único de entrada da telemetria.
// Assina MQTT, valida o contrato de evento (doc de arquitetura, seção 3.1) e
// publica no message bus (Redis Streams). Também mantém o "last seen" dos sensores.
import mqtt from 'mqtt';
import Redis from 'ioredis';
import pg from 'pg';

const MQTT_URL = process.env.MQTT_URL || 'mqtt://localhost:1883';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/drones';

const STREAM = 'detections';
const STREAM_MAXLEN = 100_000;

const redis = new Redis(REDIS_URL);
const db = new pg.Pool({ connectionString: DATABASE_URL });

// last-seen dos sensores é atualizado em lote para não martelar o Postgres
const sensorSeen = new Map();
setInterval(async () => {
  if (sensorSeen.size === 0) return;
  const entries = [...sensorSeen.entries()];
  sensorSeen.clear();
  try {
    for (const [sensorId, ts] of entries) {
      await db.query(
        `UPDATE sensors SET status = 'online', ultima_leitura = $2 WHERE id = $1`,
        [sensorId, ts],
      );
    }
    await db.query(
      `UPDATE sensors SET status = 'offline' WHERE ultima_leitura < now() - interval '60 seconds' AND status = 'online'`,
    );
  } catch (e) {
    console.error('[ingest] falha ao atualizar sensores:', e.message);
  }
}, 5000);

function validPos(pos) {
  if (typeof pos?.lat !== 'number' || typeof pos?.lon !== 'number') return 'posição inválida';
  if (Math.abs(pos.lat) > 90 || Math.abs(pos.lon) > 180) return 'lat/lon fora de faixa';
  return null;
}

function validate(event) {
  if (!event?.sensor_id || !event?.site_id) return 'sensor_id/site_id ausentes';
  if (!event.source) return 'source ausente';
  if (event.kind === 'adsb') {
    // tráfego tripulado cooperativo: exige identificação ICAO + posição
    if (!event.aircraft?.icao24) return 'aircraft.icao24 ausente';
    return validPos(event.position);
  }
  if (event.kind !== 'detection') return 'kind desconhecido';
  const pos = event.drone?.position;
  if (pos == null) {
    // sensor direcional: sem posição, mas com azimute — o Fusion triangula
    if (typeof event.drone?.bearing_deg !== 'number') return 'sem posição e sem bearing_deg';
    if (event.drone.bearing_deg < 0 || event.drone.bearing_deg >= 360) return 'bearing_deg fora de faixa';
    return null;
  }
  return validPos(pos);
}

const client = mqtt.connect(MQTT_URL, { reconnectPeriod: 2000 });

client.on('connect', () => {
  console.log('[ingest] MQTT conectado, assinando sites/+/detections');
  client.subscribe('sites/+/detections', { qos: 1 });
});

let received = 0;
client.on('message', async (_topic, payload) => {
  let event;
  try {
    event = JSON.parse(payload.toString());
  } catch {
    console.warn('[ingest] payload não-JSON descartado');
    return;
  }
  const err = validate(event);
  if (err) {
    console.warn(`[ingest] evento inválido descartado: ${err}`);
    return;
  }
  event.ts = event.ts || new Date().toISOString();
  sensorSeen.set(event.sensor_id, event.ts);
  try {
    await redis.xadd(STREAM, 'MAXLEN', '~', STREAM_MAXLEN, '*', 'event', JSON.stringify(event));
    if (++received % 200 === 0) console.log(`[ingest] ${received} eventos publicados no bus`);
  } catch (e) {
    console.error('[ingest] falha no XADD:', e.message);
  }
});

client.on('error', (e) => console.error('[ingest] MQTT erro:', e.message));
console.log('[ingest] iniciando…');
