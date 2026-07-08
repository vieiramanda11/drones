// USS mock — provedor BR-UTM estilo ASTM F3411 (Network Remote ID).
//
// Simula um USS (UAS Service Supplier) credenciado no BR-UTM. Quando a operadora
// é credenciada como USS, ela "vê o tráfego autorizado por dentro" e pode
// confirmar autorizações vigentes. Aqui geramos UM voo autorizado contínuo
// (levantamento em padrão lawn-mower) perto do site e expomos:
//   GET /uss/flights?lamin&lomin&lamax&lomax  → voos dentro do bbox (RemoteID)
//   GET /uss/authorizations                   → autorizações vigentes
//   GET /health                               → ok
//
// Os campos de posição/track/serial/authorization são inspirados no ASTM F3411
// (RemoteID). Trocar este mock por um USS REAL credenciado no BR-UTM mantém o
// MESMO contrato de resposta — o adapter e o Fusion não mudam.
//
// Sem dependências externas: http nativo, type: module.

import http from "node:http";

const PORT = Number(process.env.PORT || 8090);
const SITE_LAT = Number(process.env.SITE_LAT || -22.7230);
const SITE_LON = Number(process.env.SITE_LON || -47.1350);

const M_PER_DEG_LAT = 111320.0;

// Padrão lawn-mower dentro de ~600 m do centro do site.
const AREA_RADIUS_M = 600;
const SPEED_MPS = 8.0;
const ALT_M = 90.0;
const SERIAL = "PR-BRUTM-0001";
const OPERATOR = "Levantamento Aereo BR-UTM Ltda";
const UAS_ID = "1596ABCDEF1234567890"; // RemoteID UAS ID (formato exemplo)
const AUTH_REF = "BRUTM-AUTH-2026-000123";

function offset(lat, lon, northM, eastM) {
  return {
    lat: lat + northM / M_PER_DEG_LAT,
    lon: lon + eastM / (M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180)),
  };
}

function distM(lat1, lon1, lat2, lon2) {
  const dn = (lat2 - lat1) * M_PER_DEG_LAT;
  const de = (lon2 - lon1) * M_PER_DEG_LAT * Math.cos((lat1 * Math.PI) / 180);
  return Math.hypot(dn, de);
}

function bearingDeg(lat1, lon1, lat2, lon2) {
  const dn = (lat2 - lat1) * M_PER_DEG_LAT;
  const de = (lon2 - lon1) * M_PER_DEG_LAT * Math.cos((lat1 * Math.PI) / 180);
  return (((Math.atan2(de, dn) * 180) / Math.PI) + 360) % 360;
}

// Waypoints do padrão lawn-mower (varredura) dentro de ~±450 m do centro,
// bem dentro do raio da área autorizada (600 m).
function buildWaypoints() {
  const legs = [-450, -150, 150, 450]; // faixas norte-sul
  const wps = [];
  legs.forEach((north, i) => {
    const east = i % 2 === 0 ? -450 : 450;
    const eastEnd = i % 2 === 0 ? 450 : -450;
    wps.push(offset(SITE_LAT, SITE_LON, north, east));
    wps.push(offset(SITE_LAT, SITE_LON, north, eastEnd));
  });
  wps.push(wps[0]); // fecha o ciclo
  return wps;
}

const WAYPOINTS = buildWaypoints();

// Janela de autorização: começa 1h atrás, válida por 24h.
const VALID_FROM = new Date(Date.now() - 3600 * 1000);
const VALID_TO = new Date(Date.now() + 24 * 3600 * 1000);

// Estado do voo, avançado em tempo real.
const flight = {
  leg: 0,
  pos: { ...WAYPOINTS[0] },
  track_deg: 0,
};
let lastStep = Date.now();

function step() {
  const now = Date.now();
  const dt = (now - lastStep) / 1000;
  lastStep = now;
  if (dt <= 0) return;

  let remaining = SPEED_MPS * dt;
  while (remaining > 0) {
    const tgt = WAYPOINTS[(flight.leg + 1) % WAYPOINTS.length];
    const d = distM(flight.pos.lat, flight.pos.lon, tgt.lat, tgt.lon);
    flight.track_deg = bearingDeg(flight.pos.lat, flight.pos.lon, tgt.lat, tgt.lon);
    if (d <= remaining) {
      flight.pos = { ...tgt };
      flight.leg = (flight.leg + 1) % WAYPOINTS.length;
      remaining -= d;
    } else {
      const f = remaining / d;
      flight.pos = {
        lat: flight.pos.lat + (tgt.lat - flight.pos.lat) * f,
        lon: flight.pos.lon + (tgt.lon - flight.pos.lon) * f,
      };
      remaining = 0;
    }
  }
}

setInterval(step, 250);

function authorization() {
  return {
    ref: AUTH_REF,
    valid_from: VALID_FROM.toISOString(),
    valid_to: VALID_TO.toISOString(),
    area: { center_lat: SITE_LAT, center_lon: SITE_LON, radius_m: AREA_RADIUS_M },
  };
}

function currentFlight() {
  return {
    serial: SERIAL,
    operator: OPERATOR,
    uas_id: UAS_ID,
    position: {
      lat: Number(flight.pos.lat.toFixed(6)),
      lon: Number(flight.pos.lon.toFixed(6)),
      alt_m: ALT_M,
    },
    track_deg: Number(flight.track_deg.toFixed(1)),
    speed_mps: SPEED_MPS,
    timestamp: new Date().toISOString(),
    authorization: authorization(),
  };
}

function inBbox(f, q) {
  const { lamin, lomin, lamax, lomax } = q;
  if ([lamin, lomin, lamax, lomax].some((v) => v === undefined)) return true;
  return (
    f.position.lat >= lamin &&
    f.position.lat <= lamax &&
    f.position.lon >= lomin &&
    f.position.lon <= lomax
  );
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = url.pathname;

  if (path === "/health") {
    return sendJson(res, 200, { status: "ok", provider: "br-utm-uss-mock" });
  }

  if (path === "/uss/flights") {
    const q = {};
    for (const k of ["lamin", "lomin", "lamax", "lomax"]) {
      const v = url.searchParams.get(k);
      q[k] = v === null ? undefined : Number(v);
    }
    const f = currentFlight();
    const flights = inBbox(f, q) ? [f] : [];
    return sendJson(res, 200, { flights });
  }

  if (path === "/uss/authorizations") {
    return sendJson(res, 200, {
      authorizations: [
        {
          serial: SERIAL,
          ref: AUTH_REF,
          area: authorization().area,
          valid_from: VALID_FROM.toISOString(),
          valid_to: VALID_TO.toISOString(),
        },
      ],
    });
  }

  return sendJson(res, 404, { error: "not_found" });
});

server.listen(PORT, () => {
  console.log(`[uss-mock] BR-UTM USS (ASTM F3411) escutando na porta ${PORT}`);
  console.log(`[uss-mock] voo autorizado ${SERIAL} perto de ${SITE_LAT},${SITE_LON}`);
});
