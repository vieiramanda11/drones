// Alert Service — entrega dos alertas (doc de arquitetura, seção 3.8).
// Consome alert_jobs do bus e entrega por WhatsApp (Meta Cloud API), e-mail e
// link público compartilhável (posição ao vivo p/ a PM, sem login). Sem
// credenciais configuradas, registra como "simulado" — o painel mostra igual.
import crypto from 'node:crypto';
import Redis from 'ioredis';
import nodemailer from 'nodemailer';
import pg from 'pg';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/drones';
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || 'http://localhost:3000';

const STREAM = 'alert_jobs';
const GROUP = 'alerts';

const redis = new Redis(REDIS_URL);
const db = new pg.Pool({ connectionString: DATABASE_URL });

const smtp = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    })
  : null;

async function ensureShareLink(incidentId) {
  const existing = await db.query(
    `SELECT token FROM share_tokens WHERE incident_id = $1 AND expira_em > now()`, [incidentId]);
  if (existing.rows[0]) return `${PUBLIC_BASE_URL}/share/${existing.rows[0].token}`;
  const token = crypto.randomBytes(16).toString('hex');
  await db.query(
    `INSERT INTO share_tokens (token, incident_id, expira_em) VALUES ($1, $2, now() + interval '24 hours')`,
    [token, incidentId]);
  return `${PUBLIC_BASE_URL}/share/${token}`;
}

function buildMessage(job, shareUrl) {
  const selo = { autorizado: 'AUTORIZADO', nao_autorizado: 'NÃO AUTORIZADO', desconhecido: 'DESCONHECIDO' }[job.autorizado] || job.autorizado;
  const lines = [
    `🚨 DRONE ${selo} — zona "${job.geofence}" (severidade ${job.severidade})`,
    `Modelo: ${job.make_model || 'não identificado'}${job.drone_serial ? ` · Serial: ${job.drone_serial}` : ''}`,
    `Posição: ${job.lat?.toFixed(5)}, ${job.lon?.toFixed(5)} · Alt: ${Math.round(job.alt_m || 0)} m`,
  ];
  if (job.pilot?.lat) lines.push(`📍 Piloto estimado: ${job.pilot.lat.toFixed(5)}, ${job.pilot.lon.toFixed(5)}`);
  if (job.frz) lines.push(`⚠️ Dentro de FRZ: ${job.frz}`);
  lines.push(`Acompanhe ao vivo: ${shareUrl}`);
  return lines.join('\n');
}

// Destinatários por tenant: notification_targets ATIVOS do tenant do site.
// Se não houver targets no banco, cai nas envs (WHATSAPP_TO / ALERT_EMAIL_TO).
async function resolveTargets(siteId, tenantId) {
  const targets = { whatsapp: [], email: [] };
  try {
    const q = siteId
      ? { text: `SELECT nt.canal, nt.destino FROM notification_targets nt
                 JOIN sites s ON s.tenant_id = nt.tenant_id
                 WHERE s.id = $1 AND nt.ativo`, values: [siteId] }
      : { text: `SELECT canal, destino FROM notification_targets WHERE tenant_id = $1 AND ativo`,
          values: [tenantId] };
    const { rows } = await db.query(q);
    for (const r of rows) {
      if (targets[r.canal]) targets[r.canal].push(r.destino);
    }
  } catch (e) {
    console.error('[alerts] falha ao buscar notification_targets:', e.message);
  }
  return targets;
}

async function sendWhatsApp(message, to) {
  const { WHATSAPP_TOKEN, WHATSAPP_PHONE_ID } = process.env;
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_ID || !to) {
    return { destino: to || '(não configurado)', status: 'simulado' };
  }
  const res = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: message },
    }),
  });
  return { destino: to, status: res.ok ? 'enviado' : 'falha' };
}

async function sendEmail(message, to, subject) {
  if (!smtp || !to) return { destino: to || '(não configurado)', status: 'simulado' };
  try {
    await smtp.sendMail({ from: process.env.SMTP_USER, to, subject, text: message });
    return { destino: to, status: 'enviado' };
  } catch (e) {
    console.error('[alerts] SMTP falhou:', e.message);
    return { destino: to, status: 'falha' };
  }
}

// Envia por um canal para todos os destinos do tenant (ou env como fallback).
// Retorna uma lista de entregas {canal, destino, status}.
async function deliverChannel(canal, message, targets, subject) {
  const out = [];
  if (canal === 'whatsapp') {
    const dests = targets.whatsapp.length ? targets.whatsapp
      : (process.env.WHATSAPP_TO ? [process.env.WHATSAPP_TO] : [null]);
    for (const to of dests) out.push({ canal, ...(await sendWhatsApp(message, to)) });
  } else if (canal === 'email') {
    const dests = targets.email.length ? targets.email
      : (process.env.ALERT_EMAIL_TO ? [process.env.ALERT_EMAIL_TO] : [null]);
    for (const to of dests) out.push({ canal, ...(await sendEmail(message, to, subject)) });
  }
  return out;
}

// Webhooks (v2): POST JSON assinado (HMAC-SHA256 do corpo com o secret do
// webhook) para cada endpoint ativo do tenant do site que assina o evento.
async function dispatchWebhooks(job) {
  const eventos = ['alerta.enviado'];
  if (job.entered) eventos.push('incident.aberto'); // trilha acabou de ENTRAR na zona
  const { rows: hooks } = await db.query(
    `SELECT w.id, w.url, w.secret, w.eventos
     FROM webhooks w JOIN sites s ON s.tenant_id = w.tenant_id
     WHERE s.id = $1 AND w.ativo`,
    [job.site_id]);

  const deliveries = [];
  for (const hook of hooks) {
    for (const evento of eventos) {
      if (!hook.eventos.includes(evento)) continue;
      const body = JSON.stringify({
        evento,
        incident_id: job.incident_id,
        site_id: job.site_id,
        geofence: job.geofence,
        severidade: job.severidade,
        drone_serial: job.drone_serial,
        autorizado: job.autorizado,
        lat: job.lat,
        lon: job.lon,
        ts: job.ts,
      });
      const signature = 'sha256=' + crypto.createHmac('sha256', hook.secret).update(body).digest('hex');
      let status = 'falha';
      try {
        const res = await fetch(hook.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Sentinela-Signature': signature },
          body,
          signal: AbortSignal.timeout(5000),
        });
        status = res.ok ? 'enviado' : 'falha';
      } catch (e) {
        console.error(`[alerts] webhook ${hook.url} falhou (${evento}):`, e.message);
      }
      await db.query(
        `INSERT INTO alerts (incident_id, canal, destino, mensagem, status_entrega) VALUES ($1,'webhook',$2,$3,$4)`,
        [job.incident_id, hook.url, body, status]);
      deliveries.push({ canal: 'webhook', destino: hook.url, evento, status });
    }
  }
  return deliveries;
}

// Job de teste: valida os canais configurados do tenant sem incidente.
// Não grava em alerts (incident_id é null) nem abre incidente — só envia a
// mensagem de teste e publica um evento alert_test.
async function handleTest(job) {
  const targets = await resolveTargets(job.site_id, job.tenant_id);
  const message = '✅ Teste de alerta Sentinela — canais configurados';
  const canais = [];
  for (const canal of job.canais || ['whatsapp', 'email']) {
    const dels = await deliverChannel(canal, message, targets, '[TESTE] Sentinela');
    for (const d of dels) {
      console.log(`[alerts] teste ${canal} → ${d.destino}: ${d.status}`);
      canais.push(d);
    }
  }
  await redis.publish('rt:updates', JSON.stringify({
    type: 'alert_test', tenant_id: job.tenant_id, canais,
  }));
}

async function handle(job) {
  if (job.test === true) return handleTest(job);

  const shareUrl = await ensureShareLink(job.incident_id);
  const message = buildMessage(job, shareUrl);
  const targets = await resolveTargets(job.site_id, job.tenant_id);
  const subject = `[ALERTA] Drone ${job.autorizado === 'autorizado' ? '' : 'não autorizado '}em ${job.geofence}`;
  const deliveries = [];

  for (const canal of job.canais || ['whatsapp']) {
    if (canal === 'whatsapp' || canal === 'email') {
      deliveries.push(...(await deliverChannel(canal, message, targets, subject)));
    } else if (canal === 'link_publico') {
      deliveries.push({ canal, destino: shareUrl, status: 'enviado' });
    } else {
      deliveries.push({ canal, destino: null, status: 'simulado' }); // push: fase seguinte
    }
  }

  for (const d of deliveries) {
    await db.query(
      `INSERT INTO alerts (incident_id, canal, destino, mensagem, status_entrega) VALUES ($1,$2,$3,$4,$5)`,
      [job.incident_id, d.canal, d.destino, message, d.status]);
  }
  deliveries.push(...(await dispatchWebhooks(job)));
  await redis.publish('rt:updates', JSON.stringify({
    type: 'alert', site_id: job.site_id, incident_id: job.incident_id,
    geofence: job.geofence, severidade: job.severidade, canais: deliveries,
  }));
  console.log(`[alerts] incidente ${job.incident_id.slice(0, 8)}: ${deliveries.map(d => `${d.canal}=${d.status}`).join(' ')}`);
}

async function main() {
  try {
    await redis.xgroup('CREATE', STREAM, GROUP, '$', 'MKSTREAM');
  } catch (e) {
    if (!String(e.message).includes('BUSYGROUP')) throw e;
  }
  console.log('[alerts] consumindo alert_jobs…');
  for (;;) {
    const res = await redis.xreadgroup('GROUP', GROUP, 'alerts-1', 'COUNT', 20, 'BLOCK', 2000, 'STREAMS', STREAM, '>');
    if (!res) continue;
    for (const [, entries] of res) {
      for (const [id, fields] of entries) {
        try {
          await handle(JSON.parse(fields[1]));
        } catch (e) {
          console.error('[alerts] erro no job:', e.message);
        }
        await redis.xack(STREAM, GROUP, id);
      }
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
