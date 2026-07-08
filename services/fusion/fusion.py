"""Fusion/Tracker — o miolo do pipeline (doc de arquitetura, seção 3.4).

Consome detecções do bus e:
  - associa detecções a trilhas (por serial; por rf_fingerprint p/ sensores
    direcionais; fallback nearest-neighbor p/ fontes sem ID, ex. radar)
  - triangula bearings de sensores direcionais e suaviza com Kalman
    (trilhas com metodo "triangulacao" + precisao_m estimada)
  - deduplica o mesmo drone visto por N sensores (funde por janela temporal)
  - aplica o selo autorizado / não-autorizado / desconhecido
    (watchlist > SARPAS assistido > FRZ embutida)
  - grava posições na hypertable (Timescale)
  - avalia geofences (com debounce) → cria incidentes e emite alert jobs
  - publica estado das trilhas para o WebSocket Gateway (mapa ao vivo)
  - repassa tráfego tripulado ADS-B (kind "adsb") como contexto do mapa,
    sem geofence/incidente
"""
import json
import os
import time
import urllib.request
import uuid
from datetime import datetime, timezone

import psycopg
import redis as redislib
from shapely.geometry import Point, shape

import sarpas
from kalman import KalmanCV, triangulate

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
DATABASE_URL = os.environ.get("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/drones")
BRUTM_URL = os.environ.get("BRUTM_URL", "http://uss-mock:8090").rstrip("/")

STREAM = "detections"
GROUP = "fusion"
ALERT_STREAM = "alert_jobs"
CHANNEL = "rt:updates"

EMIT_MIN_INTERVAL_S = 0.4      # taxa máxima de estado fundido por trilha (dedup multi-sensor)
TRACK_TIMEOUT_S = 12           # sem detecção por este tempo → trilha encerra
NN_MAX_DIST_M = 300            # associação sem serial: raio máximo
CONFIG_REFRESH_S = 20
BEARING_WINDOW_S = 2.0         # janela p/ juntar bearings de sensores distintos
ADSB_TIMEOUT_S = 15            # sem update ADS-B por este tempo → some do mapa

SEV_ORDER = {"baixa": 0, "media": 1, "alta": 2, "critica": 3}


def now_utc():
    return datetime.now(timezone.utc)


def parse_ts(s):
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        return now_utc()


class Config:
    """Cache de geofences/FRZs/watchlist/sites/sensores/SARPAS, recarregado periodicamente."""

    def __init__(self, db):
        self.db = db
        self.geofences = {}     # site_id -> [ {id, nome, poly, severidade, regras} ]
        self.frz = []           # [ {nome, categoria, poly} ]
        self.watch = {}         # tenant_id -> {serial: tipo}
        self.site_tenant = {}   # site_id -> tenant_id
        self.sensor_pos = {}    # sensor_id -> (lat, lon) — p/ triangulação
        self.sarpas = {}        # tenant_id -> [ {drone_serial, centro_lat, centro_lon, raio_m, inicio, fim} ]
        self.brutm = []         # [ {drone_serial, centro_lat, centro_lon, raio_m, inicio, fim} ] (autorizações USS BR-UTM, todos os tenants)
        self._loaded = 0

    def refresh(self, force=False):
        if not force and time.monotonic() - self._loaded < CONFIG_REFRESH_S:
            return
        self._loaded = time.monotonic()
        with self.db.cursor() as cur:
            cur.execute("SELECT id, tenant_id FROM sites")
            self.site_tenant = {str(r[0]): str(r[1]) for r in cur.fetchall()}

            cur.execute("""SELECT id, site_id, nome, ST_AsGeoJSON(geom::geometry), severidade, regras
                           FROM geofences WHERE ativo""")
            gfs = {}
            for gid, site_id, nome, gj, sev, regras in cur.fetchall():
                gfs.setdefault(str(site_id), []).append({
                    "id": str(gid), "nome": nome, "poly": shape(json.loads(gj)),
                    "severidade": sev, "regras": regras or {},
                })
            self.geofences = gfs

            cur.execute("""SELECT nome, categoria, ST_AsGeoJSON(geom::geometry),
                                  temporaria, inicio, fim
                           FROM frz_zones""")
            self.frz = [{"nome": n, "categoria": c, "poly": shape(json.loads(gj)),
                         "temporaria": bool(temp), "inicio": ini, "fim": fim}
                        for n, c, gj, temp, ini, fim in cur.fetchall()]

            cur.execute("SELECT tenant_id, drone_serial, tipo FROM watchlist")
            watch = {}
            for tenant_id, serial, tipo in cur.fetchall():
                watch.setdefault(str(tenant_id), {})[serial] = tipo
            self.watch = watch

            cur.execute("SELECT id, lat, lon FROM sensors WHERE lat IS NOT NULL AND lon IS NOT NULL")
            self.sensor_pos = {str(r[0]): (r[1], r[2]) for r in cur.fetchall()}

            cur.execute("""SELECT tenant_id, drone_serial, centro_lat, centro_lon, raio_m, inicio, fim
                           FROM sarpas_authorizations""")
            sar = {}
            for tenant_id, serial, clat, clon, raio, ini, fim in cur.fetchall():
                sar.setdefault(str(tenant_id), []).append({
                    "drone_serial": serial, "centro_lat": clat, "centro_lon": clon,
                    "raio_m": raio, "inicio": ini, "fim": fim,
                })
            self.sarpas = sar

        self._refresh_brutm()

    def _refresh_brutm(self):
        """Carrega as autorizações vigentes do USS BR-UTM (GET /uss/authorizations).

        Reusa a mesma forma de autorização do SARPAS (drone_serial, centro,
        raio, janela) p/ que sarpas.check_authorization funcione igual. Tolerante
        a falha: se o USS cair, mantém a lista anterior.
        """
        try:
            req = urllib.request.Request(f"{BRUTM_URL}/uss/authorizations",
                                         headers={"User-Agent": "sentinela-fusion"})
            with urllib.request.urlopen(req, timeout=5) as resp:
                payload = json.load(resp)
        except Exception as e:
            print(f"[fusion] USS BR-UTM indisponível ({e}); mantendo autorizações anteriores", flush=True)
            return
        brutm = []
        for a in payload.get("authorizations") or []:
            area = a.get("area") or {}
            try:
                ini = datetime.fromisoformat(a["valid_from"].replace("Z", "+00:00"))
                fim = datetime.fromisoformat(a["valid_to"].replace("Z", "+00:00"))
            except (KeyError, ValueError, AttributeError):
                continue
            brutm.append({
                "drone_serial": a.get("serial"),
                "centro_lat": area.get("center_lat"), "centro_lon": area.get("center_lon"),
                "raio_m": area.get("radius_m"), "inicio": ini, "fim": fim,
            })
        self.brutm = brutm


class Track:
    def __init__(self, site_id, serial, make_model, ts, metodo="gps"):
        self.id = str(uuid.uuid4())
        self.site_id = site_id
        self.serial = serial
        self.make_model = make_model
        self.metodo = metodo            # gps | triangulacao | radar
        self.first_seen = ts
        self.last_seen = ts
        self.last_emit = 0.0
        self.lat = self.lon = None
        self.alt_m = self.speed_mps = self.heading_deg = self.rssi = None
        self.pilot = None
        self.autorizado = "desconhecido"
        self.fonte_selo = None          # watchlist | brutm | sarpas | frz | None
        self.frz_nome = None
        self.brutm_authorized = False   # evento brutm_uss trouxe authorized=true
        self.zones = {}  # geofence_id -> {"inside": bool, "last_alert": float, "incident_id": str|None}
        # triangulação (sensores direcionais)
        self.fingerprint = None
        self.bearings = {}              # sensor_id -> (bearing_deg, monotonic)
        self.kf = None                  # KalmanCV
        self.kf_last = None             # monotonic do último predict/update
        self.precisao_m = None


class Fusion:
    def __init__(self):
        self.r = redislib.Redis.from_url(REDIS_URL, decode_responses=True)
        self.db = psycopg.connect(DATABASE_URL, autocommit=True)
        self.cfg = Config(self.db)
        self.tracks = {}          # track_id -> Track
        self.by_serial = {}       # (site_id, serial) -> track_id
        self.by_fingerprint = {}  # (site_id, rf_fingerprint) -> track_id
        self.adsb_seen = {}       # (site_id, icao24) -> monotonic do último update
        self.pending_points = []

        try:
            self.r.xgroup_create(STREAM, GROUP, id="$", mkstream=True)
        except redislib.ResponseError as e:
            if "BUSYGROUP" not in str(e):
                raise

    # ---------- associação / dedup ----------

    def _register(self, track):
        self.tracks[track.id] = track
        with self.db.cursor() as cur:
            cur.execute(
                """INSERT INTO tracks (id, site_id, drone_serial, make_model, first_seen, last_seen, metodo)
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                (track.id, track.site_id, track.serial, track.make_model,
                 track.first_seen, track.last_seen, track.metodo))
        print(f"[fusion] nova trilha {track.id[:8]} serial={track.serial} metodo={track.metodo}", flush=True)
        return track

    def associate(self, event):
        site_id = event["site_id"]
        serial = event["drone"].get("serial")
        ts = parse_ts(event["ts"])
        if serial:
            tid = self.by_serial.get((site_id, serial))
            if tid and tid in self.tracks:
                return self.tracks[tid]
            metodo = "remote_id" if event.get("source") == "brutm_uss" else "gps"
            track = Track(site_id, serial, event["drone"].get("make_model"), ts, metodo=metodo)
            self.by_serial[(site_id, serial)] = track.id
        else:
            # fonte sem identificador (ex.: radar): nearest-neighbor
            pos = event["drone"]["position"]
            best, best_d = None, NN_MAX_DIST_M
            for t in self.tracks.values():
                if t.site_id != site_id or t.serial or t.lat is None or t.metodo == "triangulacao":
                    continue
                d = ((t.lat - pos["lat"]) ** 2 + (t.lon - pos["lon"]) ** 2) ** 0.5 * 111_320
                if d < best_d:
                    best, best_d = t, d
            if best:
                return best
            metodo = "radar" if event.get("source") == "radar" else "gps"
            track = Track(site_id, None, event["drone"].get("make_model"), ts, metodo=metodo)
        return self._register(track)

    def associate_fingerprint(self, event):
        """Sensores direcionais não têm serial: associa pela assinatura RF."""
        site_id = event["site_id"]
        fp = event["drone"]["rf_fingerprint"]
        tid = self.by_fingerprint.get((site_id, fp))
        if tid and tid in self.tracks:
            return self.tracks[tid]
        track = Track(site_id, None, event["drone"].get("make_model"),
                      parse_ts(event["ts"]), metodo="triangulacao")
        track.fingerprint = fp
        self.by_fingerprint[(site_id, fp)] = track.id
        return self._register(track)

    # ---------- selo de autorização ----------

    def seal(self, track):
        """Aplica o selo. Retorna (autorizado, frz_nome, fonte_selo).

        Ordem: watchlist(black) > watchlist(white) > BR-UTM autorizado >
        SARPAS > FRZ(nao_autorizado) > desconhecido. A blacklist do tenant
        vence tudo — inclusive um brutm.authorized do próprio feed do USS.
        """
        tenant = self.cfg.site_tenant.get(track.site_id)
        wl = self.cfg.watch.get(tenant, {})
        if track.serial and wl.get(track.serial) == "black":
            return "nao_autorizado", "blacklist do tenant", "watchlist"
        if track.serial and wl.get(track.serial) == "white":
            return "autorizado", None, "watchlist"
        # BR-UTM: (a) o próprio evento do USS trouxe authorized=true, ou
        # (b) uma outra fonte casa com uma autorização BR-UTM vigente na área.
        if track.brutm_authorized:
            return "autorizado", None, "brutm"
        via_brutm = sarpas.check_authorization(track.serial, track.lat, track.lon,
                                               track.last_seen, self.cfg.brutm)
        if via_brutm:
            return via_brutm, None, "brutm"
        via_sarpas = sarpas.check_authorization(track.serial, track.lat, track.lon, track.last_seen,
                                                self.cfg.sarpas.get(tenant, []))
        if via_sarpas:
            return via_sarpas, "SARPAS", "sarpas"
        p = Point(track.lon, track.lat)
        for frz in self.cfg.frz:
            # FRZ temporária (NOTAM) só vale se a detecção cai dentro da janela.
            if frz.get("temporaria"):
                ini, fim = frz.get("inicio"), frz.get("fim")
                if (ini is not None and track.last_seen < ini) or \
                   (fim is not None and track.last_seen > fim):
                    continue
            if frz["poly"].covers(p):
                return "nao_autorizado", frz["nome"], "frz"
        return "desconhecido", None, None

    # ---------- geofence + incidentes ----------

    def eval_geofences(self, track):
        p = Point(track.lon, track.lat)
        for gf in self.cfg.geofences.get(track.site_id, []):
            state = track.zones.setdefault(gf["id"], {"inside": False, "last_alert": 0.0, "incident_id": None})
            inside = gf["poly"].covers(p)
            if not inside:
                state["inside"] = False
                continue
            entered = not state["inside"]
            state["inside"] = True

            regras = gf["regras"]
            if track.autorizado == "autorizado" and regras.get("whitelist_passa", True):
                continue  # drone da casa em zona que permite

            cooldown = float(regras.get("cooldown_s", 120))
            if not entered and time.monotonic() - state["last_alert"] < cooldown:
                continue  # debounce: drone circulando não gera 200 alertas
            state["last_alert"] = time.monotonic()

            incident_id = state["incident_id"] or self._open_incident(track, gf)
            state["incident_id"] = incident_id
            self._emit_alert_job(track, gf, incident_id, entered)

    def _open_incident(self, track, gf):
        with self.db.cursor() as cur:
            # reaproveita incidente aberto da mesma trilha+zona (ex.: reinício do fusion)
            cur.execute(
                """SELECT id, severidade_max FROM incidents
                   WHERE track_id = %s AND geofence_id = %s AND status != 'encerrado'""",
                (track.id, gf["id"]))
            row = cur.fetchone()
            if row:
                iid, sev = str(row[0]), row[1]
                if SEV_ORDER[gf["severidade"]] > SEV_ORDER[sev]:
                    cur.execute("UPDATE incidents SET severidade_max = %s WHERE id = %s",
                                (gf["severidade"], iid))
                return iid
            cur.execute(
                """INSERT INTO incidents (site_id, track_id, geofence_id, drone_serial, make_model,
                                          autorizado, severidade_max, inicio)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
                (track.site_id, track.id, gf["id"], track.serial, track.make_model,
                 track.autorizado, gf["severidade"], track.last_seen))
            iid = str(cur.fetchone()[0])
        print(f"[fusion] INCIDENTE {iid[:8]}: {track.serial or track.id[:8]} em '{gf['nome']}' "
              f"({gf['severidade']}, {track.autorizado})", flush=True)
        self.r.publish(CHANNEL, json.dumps({
            "type": "incident_open", "site_id": track.site_id, "incident_id": iid,
            "geofence": gf["nome"], "severidade": gf["severidade"],
            "drone_serial": track.serial, "autorizado": track.autorizado,
        }))
        return iid

    def _emit_alert_job(self, track, gf, incident_id, entered):
        self.r.xadd(ALERT_STREAM, {"job": json.dumps({
            "incident_id": incident_id,
            "site_id": track.site_id,
            "track_id": track.id,
            "geofence": gf["nome"],
            "severidade": gf["severidade"],
            "canais": gf["regras"].get("canais", ["whatsapp"]),
            "drone_serial": track.serial,
            "make_model": track.make_model,
            "autorizado": track.autorizado,
            "frz": track.frz_nome,
            "lat": track.lat, "lon": track.lon, "alt_m": track.alt_m,
            "pilot": track.pilot,
            "entered": entered,
            "ts": track.last_seen.isoformat(),
        })}, maxlen=10_000, approximate=True)

    # ---------- processamento de evento ----------

    def process(self, event):
        self.cfg.refresh()
        if event.get("kind") == "adsb":
            return self.process_adsb(event)
        if event.get("source") == "rf_direcional":
            return self.process_bearing(event)

        track = self.associate(event)
        drone = event["drone"]
        pos = drone["position"]
        ts = parse_ts(event["ts"])

        # BR-UTM (Network Remote ID): fonte cooperativa por serial. Marca o
        # método remote_id e, se o feed do USS confirma autorização, guarda a
        # flag p/ o selo (a blacklist ainda vence — ver seal()).
        if event.get("source") == "brutm_uss":
            track.metodo = "remote_id"
            track.brutm_authorized = bool((event.get("brutm") or {}).get("authorized"))

        track.last_seen = max(track.last_seen, ts)
        track.lat, track.lon = pos["lat"], pos["lon"]
        track.alt_m = pos.get("alt_m")
        track.speed_mps = drone.get("speed_mps")
        track.heading_deg = drone.get("heading_deg")
        # dedup: com N sensores vendo o mesmo drone, mantém o de melhor sinal
        if drone.get("rssi") is not None:
            track.rssi = max(track.rssi, drone["rssi"]) if track.rssi is not None else drone["rssi"]
        if event.get("pilot"):
            track.pilot = event["pilot"]

        self.emit(track, event, ts)

    # ---------- triangulação (sensores direcionais) ----------

    def process_bearing(self, event):
        drone = event["drone"]
        if not drone.get("rf_fingerprint") or drone.get("bearing_deg") is None:
            return
        track = self.associate_fingerprint(event)
        ts = parse_ts(event["ts"])
        track.last_seen = max(track.last_seen, ts)
        now = time.monotonic()
        track.bearings[event["sensor_id"]] = (float(drone["bearing_deg"]), now)

        # bearings frescos (janela de 2s) de sensores com posição conhecida
        fresh = [(sid, brg) for sid, (brg, t) in track.bearings.items()
                 if now - t <= BEARING_WINDOW_S and sid in self.cfg.sensor_pos]
        if len(fresh) < 2:
            return
        (sid1, brg1), (sid2, brg2) = fresh[0], fresh[1]
        fix = triangulate(self.cfg.sensor_pos[sid1], brg1, self.cfg.sensor_pos[sid2], brg2)
        if fix is None:
            return  # geometria ruim (retas ~paralelas) — espera a próxima amostra

        if track.kf is None:
            track.kf = KalmanCV(fix[0], fix[1])
        else:
            track.kf.predict(now - track.kf_last)
            track.kf.update(fix[0], fix[1])
        track.kf_last = now

        track.lat, track.lon = round(track.kf.lat, 6), round(track.kf.lon, 6)
        speed, heading = track.kf.speed_heading()
        track.speed_mps = round(speed, 1)
        track.heading_deg = round(heading, 1) if heading is not None else None
        track.precisao_m = round(track.kf.precision_m(), 1)
        if drone.get("rssi") is not None:
            track.rssi = max(track.rssi, drone["rssi"]) if track.rssi is not None else drone["rssi"]

        self.emit(track, event, ts)

    # ---------- ADS-B (tráfego tripulado: só contexto, sem geofence/incidente) ----------

    def process_adsb(self, event):
        ac = event.get("aircraft") or {}
        pos = event.get("position") or {}
        icao = ac.get("icao24")
        site_id = event["site_id"]
        if not icao:
            return
        payload = {
            "icao24": icao, "callsign": ac.get("callsign"), "tipo": ac.get("tipo"),
            "lat": pos.get("lat"), "lon": pos.get("lon"), "alt_m": pos.get("alt_m"),
            "speed_mps": event.get("speed_mps"), "heading_deg": event.get("heading_deg"),
            "ts": event.get("ts"),
        }
        if (site_id, icao) not in self.adsb_seen:
            print(f"[fusion] adsb: {ac.get('callsign') or icao} visível em {site_id[:8]}", flush=True)
        self.adsb_seen[(site_id, icao)] = time.monotonic()
        self.r.publish(CHANNEL, json.dumps({"type": "adsb", "site_id": site_id, "aircraft": payload}))
        self.r.hset(f"live:adsb:{site_id}", icao, json.dumps(payload))
        self.r.expire(f"live:adsb:{site_id}", 60)

    # ---------- emissão fundida (selo, persistência, geofence, publish) ----------

    def emit(self, track, event, ts):
        # taxa limitada — é aqui que N sensores viram 1 trilha
        if time.monotonic() - track.last_emit < EMIT_MIN_INTERVAL_S:
            return
        track.last_emit = time.monotonic()

        autorizado, frz_nome, fonte_selo = self.seal(track)
        track.fonte_selo = fonte_selo
        if autorizado != track.autorizado:
            track.autorizado = autorizado
            track.frz_nome = frz_nome
            with self.db.cursor() as cur:
                cur.execute("UPDATE tracks SET autorizado = %s WHERE id = %s", (autorizado, track.id))

        self.pending_points.append((
            ts, track.id, track.site_id, track.lat, track.lon, track.alt_m,
            track.speed_mps, track.heading_deg, track.rssi,
            (track.pilot or {}).get("lat"), (track.pilot or {}).get("lon"),
            event.get("source"), event.get("sensor_id"),
        ))
        track.rssi = None  # reinicia a fusão de RSSI para a próxima janela

        state = {
            "type": "track", "site_id": track.site_id,
            "track": {
                "id": track.id, "serial": track.serial, "make_model": track.make_model,
                "lat": track.lat, "lon": track.lon, "alt_m": track.alt_m,
                "speed_mps": track.speed_mps, "heading_deg": track.heading_deg,
                "autorizado": track.autorizado, "frz": track.frz_nome,
                "fonte_selo": track.fonte_selo,
                "metodo": track.metodo, "precisao_m": track.precisao_m,
                "pilot": track.pilot, "ts": track.last_seen.isoformat(),
            },
        }
        self.r.publish(CHANNEL, json.dumps(state))
        self.r.hset(f"live:tracks:{track.site_id}", track.id, json.dumps(state["track"]))
        self.r.expire(f"live:tracks:{track.site_id}", 60)

        self.eval_geofences(track)

    # ---------- housekeeping ----------

    def flush_points(self):
        if not self.pending_points:
            return
        pts, self.pending_points = self.pending_points, []
        with self.db.cursor() as cur:
            cur.executemany(
                """INSERT INTO track_points (ts, track_id, site_id, lat, lon, alt_m, speed_mps,
                                             heading_deg, rssi, pilot_lat, pilot_lon, source, sensor_id)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""", pts)

    def expire_tracks(self):
        cutoff = now_utc()
        for track in list(self.tracks.values()):
            if (cutoff - track.last_seen).total_seconds() < TRACK_TIMEOUT_S:
                continue
            with self.db.cursor() as cur:
                cur.execute("UPDATE tracks SET status = 'encerrado', last_seen = %s WHERE id = %s",
                            (track.last_seen, track.id))
                cur.execute("UPDATE incidents SET fim = %s WHERE track_id = %s AND fim IS NULL",
                            (track.last_seen, track.id))
            self.r.hdel(f"live:tracks:{track.site_id}", track.id)
            self.r.publish(CHANNEL, json.dumps(
                {"type": "track_end", "site_id": track.site_id, "track_id": track.id}))
            del self.tracks[track.id]
            if track.serial:
                self.by_serial.pop((track.site_id, track.serial), None)
            if track.fingerprint:
                self.by_fingerprint.pop((track.site_id, track.fingerprint), None)
            print(f"[fusion] trilha encerrada {track.id[:8]}", flush=True)

    def expire_adsb(self):
        now = time.monotonic()
        for (site_id, icao), last in list(self.adsb_seen.items()):
            if now - last <= ADSB_TIMEOUT_S:
                continue
            del self.adsb_seen[(site_id, icao)]
            self.r.hdel(f"live:adsb:{site_id}", icao)
            self.r.publish(CHANNEL, json.dumps(
                {"type": "adsb_end", "site_id": site_id, "icao24": icao}))
            print(f"[fusion] adsb fora de alcance: {icao}", flush=True)

    def run(self):
        self.cfg.refresh(force=True)
        print(f"[fusion] pronto — {sum(len(v) for v in self.cfg.geofences.values())} geofences, "
              f"{len(self.cfg.frz)} FRZs", flush=True)
        last_house = 0.0
        while True:
            msgs = self.r.xreadgroup(GROUP, "fusion-1", {STREAM: ">"}, count=200, block=300)
            for _stream, entries in msgs or []:
                ids = []
                for mid, fields in entries:
                    ids.append(mid)
                    try:
                        self.process(json.loads(fields["event"]))
                    except Exception as e:  # evento ruim não derruba o pipeline
                        print(f"[fusion] erro processando evento: {e!r}", flush=True)
                if ids:
                    self.r.xack(STREAM, GROUP, *ids)
            if time.monotonic() - last_house > 1.0:
                last_house = time.monotonic()
                self.flush_points()
                self.expire_tracks()
                self.expire_adsb()


if __name__ == "__main__":
    while True:
        try:
            Fusion().run()
        except (redislib.ConnectionError, psycopg.OperationalError) as e:
            print(f"[fusion] dependência indisponível ({e}); retry em 3s", flush=True)
            time.sleep(3)
