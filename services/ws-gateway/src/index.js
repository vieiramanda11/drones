// WebSocket Gateway — empurra estado de trilhas/alertas para o navegador
// (doc de arquitetura, seção 3.9). Isolamento por tenant/site via rooms.
// Aceita dois modos de auth: JWT (usuário logado) e share token (link público
// enviado à PM — só recebe a trilha daquele incidente, sem login).
import http from 'node:http';
import { Server } from 'socket.io';
import Redis from 'ioredis';
import jwt from 'jsonwebtoken';
import pg from 'pg';

const PORT = Number(process.env.PORT || 8081);
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/drones';
// JWT_SECRET é obrigatório — sem fallback inseguro (encerra se ausente).
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('[ws] JWT_SECRET é obrigatório e não foi definido — encerrando.');
  process.exit(1);
}

const db = new pg.Pool({ connectionString: DATABASE_URL });
const sub = new Redis(REDIS_URL);

const server = http.createServer((_req, res) => { res.writeHead(200); res.end('ok'); });
const io = new Server(server, { cors: { origin: '*' } });

io.use(async (socket, next) => {
  const { token, shareToken } = socket.handshake.auth || {};
  try {
    if (shareToken) {
      const q = await db.query(
        `SELECT st.incident_id, i.track_id, i.site_id FROM share_tokens st
         JOIN incidents i ON i.id = st.incident_id
         WHERE st.token = $1 AND st.expira_em > now()`, [shareToken]);
      if (!q.rows[0]) return next(new Error('share token inválido ou expirado'));
      socket.data.share = q.rows[0];
      return next();
    }
    const claims = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    const sites = await db.query(`SELECT id FROM sites WHERE tenant_id = $1`, [claims.tenant_id]);
    socket.data.siteIds = sites.rows.map((r) => r.id);
    return next();
  } catch {
    return next(new Error('não autorizado'));
  }
});

io.on('connection', (socket) => {
  if (socket.data.share) {
    socket.join(`strack:${socket.data.share.track_id}`);
    socket.emit('share_info', socket.data.share);
  } else {
    for (const siteId of socket.data.siteIds) socket.join(`site:${siteId}`);
  }
});

sub.subscribe('rt:updates');
sub.on('message', (_channel, raw) => {
  let msg;
  try { msg = JSON.parse(raw); } catch { return; }
  io.to(`site:${msg.site_id}`).emit(msg.type, msg);
  if (msg.type === 'track') io.to(`strack:${msg.track.id}`).emit('track', msg);
  if (msg.type === 'track_end') io.to(`strack:${msg.track_id}`).emit('track_end', msg);
});

server.listen(PORT, () => console.log(`[ws] escutando :${PORT}`));
