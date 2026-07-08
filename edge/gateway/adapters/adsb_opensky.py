"""Adapter ADS-B REAL — tráfego tripulado ao vivo via OpenSky Network.

Puxa o estado das aeronaves dentro de um bounding box ao redor do site pela API
pública do OpenSky e emite no MESMO contrato `kind: "adsb"` do simulador — logo
o mapa mostra AVIÃO DE VERDADE sobrevoando a região, sem tocar no resto do pipeline.

Por que dead-reckoning: a API do OpenSky tem rate limit apertado (anônimo é bem
restrito; com conta OAuth folga mais, mas ainda não dá 1 Hz). Então puxamos a cada
POLL_S (~30s) e, ENTRE as puxadas, avançamos cada aeronave pela própria velocidade
e rumo, emitindo a 1 Hz. Downstream vê um fluxo contínuo e o rate limit fica feliz.

Config (env):
  ADSB_BBOX_DEG        meia-largura do bbox em graus (default 0.5 ~ ±55 km)
  OPENSKY_CLIENT_ID    (opcional) client_id OAuth2 — conta gratuita OpenSky
  OPENSKY_CLIENT_SECRET(opcional) client_secret OAuth2
  OPENSKY_POLL_S       intervalo de consulta à API (default 30)
Sem credenciais, tenta anônimo (pode ser bloqueado/limitado pelo OpenSky).

O bbox default ao redor de Paulínia/SP alcança o aeroporto de Viracopos (VCP),
então normalmente há tráfego real para exibir.
"""
import json
import math
import os
import time
import urllib.parse
import urllib.request

from adapters.sim import SENSORS, SITE_ID, SITE_LAT, SITE_LON, _iso_now

BBOX_DEG = float(os.environ.get("ADSB_BBOX_DEG", "0.5"))
POLL_S = float(os.environ.get("OPENSKY_POLL_S", "30"))
EMIT_INTERVAL_S = 1.0
STALE_S = POLL_S * 2 + 5  # sem aparecer em 2 ciclos → saiu da área

CLIENT_ID = os.environ.get("OPENSKY_CLIENT_ID", "").strip()
CLIENT_SECRET = os.environ.get("OPENSKY_CLIENT_SECRET", "").strip()

STATES_URL = "https://opensky-network.org/api/states/all"
TOKEN_URL = ("https://auth.opensky-network.org/auth/realms/"
             "opensky-network/protocol/openid-connect/token")
M_PER_DEG_LAT = 111_320.0

# OpenSky "category" → rótulo grosseiro (nem sempre presente)
_CAT_HELI = 7


def _get_token():
    if not (CLIENT_ID and CLIENT_SECRET):
        return None
    data = urllib.parse.urlencode({
        "grant_type": "client_credentials",
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
    }).encode()
    req = urllib.request.Request(TOKEN_URL, data=data,
                                 headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.load(resp)["access_token"]


class AdsbOpenSkyAdapter:
    def __init__(self):
        self._cache = {}          # icao24 -> {lat, lon, alt_m, speed, track, tipo, callsign, seen}
        self._last_poll = 0.0
        self._last_emit = 0.0
        self._last_step = time.monotonic()
        self._token = None
        self._token_at = 0.0
        self._warned = False
        print(f"[adsb_opensky] ADS-B REAL ativo (OpenSky, bbox ±{BBOX_DEG}°, poll {POLL_S:.0f}s, "
              f"auth={'oauth' if CLIENT_ID else 'anônimo'})", flush=True)

    def _fetch(self):
        lamin, lamax = SITE_LAT - BBOX_DEG, SITE_LAT + BBOX_DEG
        lomin, lomax = SITE_LON - BBOX_DEG, SITE_LON + BBOX_DEG
        qs = urllib.parse.urlencode({"lamin": lamin, "lomin": lomin, "lamax": lamax, "lomax": lomax})
        headers = {"User-Agent": "sentinela-gateway"}
        if CLIENT_ID:
            if not self._token or time.monotonic() - self._token_at > 1500:
                self._token = _get_token()
                self._token_at = time.monotonic()
            headers["Authorization"] = f"Bearer {self._token}"
        req = urllib.request.Request(f"{STATES_URL}?{qs}", headers=headers)
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.load(resp)

    def _poll_api(self):
        try:
            payload = self._fetch()
        except Exception as e:  # rede/limite/credencial — mantém cache e tenta depois
            if not self._warned:
                print(f"[adsb_opensky] falha ao consultar OpenSky ({e}); "
                      f"mantendo últimas posições e tentando de novo", flush=True)
                self._warned = True
            return
        self._warned = False
        now = time.monotonic()
        seen_now = set()
        for s in payload.get("states") or []:
            icao24 = (s[0] or "").strip()
            lon, lat = s[5], s[6]
            on_ground = s[8]
            if not icao24 or lat is None or lon is None or on_ground:
                continue
            callsign = (s[1] or "").strip() or icao24.upper()
            alt = s[13] if s[13] is not None else (s[7] or 0.0)  # geo_altitude, senão baro
            velocity = s[9] or 0.0
            track = s[10] or 0.0
            category = s[17] if len(s) > 17 else None
            tipo = "helicoptero" if category == _CAT_HELI else "aviao"
            self._cache[icao24] = {
                "callsign": callsign, "lat": lat, "lon": lon, "alt_m": alt,
                "speed": velocity, "track": track, "tipo": tipo, "seen": now,
            }
            seen_now.add(icao24)
        # remove quem sumiu há muito tempo
        for icao24 in [k for k, v in self._cache.items() if now - v["seen"] > STALE_S]:
            del self._cache[icao24]
        print(f"[adsb_opensky] {len(seen_now)} aeronaves reais no bbox", flush=True)

    def _advance(self, dt):
        """Dead-reckoning: move cada aeronave por velocidade × rumo entre puxadas."""
        for a in self._cache.values():
            if a["speed"] <= 0:
                continue
            d = a["speed"] * dt
            rad = math.radians(a["track"])
            dn = d * math.cos(rad)
            de = d * math.sin(rad)
            a["lat"] += dn / M_PER_DEG_LAT
            a["lon"] += de / (M_PER_DEG_LAT * math.cos(math.radians(a["lat"])))

    def poll(self):
        now = time.monotonic()
        dt = now - self._last_step
        self._last_step = now

        if now - self._last_poll >= POLL_S:
            self._last_poll = now
            self._poll_api()

        self._advance(dt)

        if now - self._last_emit < EMIT_INTERVAL_S or not self._cache:
            return []
        self._last_emit = now

        events = []
        for icao24, a in self._cache.items():
            events.append({
                "sensor_id": SENSORS[0]["id"],
                "site_id": SITE_ID,
                "ts": _iso_now(),
                "kind": "adsb",
                "source": "adsb",
                "aircraft": {"icao24": icao24, "callsign": a["callsign"], "tipo": a["tipo"]},
                "position": {"lat": round(a["lat"], 6), "lon": round(a["lon"], 6),
                             "alt_m": round(a["alt_m"], 1)},
                "speed_mps": round(a["speed"], 1),
                "heading_deg": round(a["track"], 1),
                "raw_ref": "opensky",
            })
        return events
