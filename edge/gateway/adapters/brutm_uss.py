"""Adapter BR-UTM (Network Remote ID, ASTM F3411) — feed de USS credenciado.

Quando a operadora é credenciada como USS no BR-UTM, ela "vê o tráfego
autorizado por dentro": consulta o provedor USS e recebe os voos autorizados
com posição RemoteID + a autorização vigente. Este adapter faz poll do provedor
(o `services/uss-mock` no MVP; um USS real credenciado mantém o mesmo contrato)
e emite no MESMO contrato de detecção do resto do pipeline (`kind: "detection"`),
marcando um bloco extra `brutm` com a autorização.

Espelha o estilo do adsb_opensky.py: puxa a cada BRUTM_POLL_S e reemite a última
posição a ~1 Hz entre as puxadas (o feed do USS já traz movimento real; aqui só
mantemos o fluxo contínuo p/ downstream sem estressar o provedor).

Config (env):
  BRUTM_URL       base do provedor USS (default http://uss-mock:8090)
  BRUTM_POLL_S    intervalo de consulta ao USS (default 5)
  BRUTM_BBOX_DEG  meia-largura do bbox em graus (default 0.5)
Usa urllib nativo, sem dependências novas.
"""
import json
import os
import time
import urllib.parse
import urllib.request

from adapters.sim import SENSORS, SITE_ID, SITE_LAT, SITE_LON, _iso_now

BRUTM_URL = os.environ.get("BRUTM_URL", "http://uss-mock:8090").rstrip("/")
POLL_S = float(os.environ.get("BRUTM_POLL_S", "5"))
BBOX_DEG = float(os.environ.get("BRUTM_BBOX_DEG", "0.5"))
EMIT_INTERVAL_S = 1.0


class BrutmUssAdapter:
    def __init__(self):
        self._cache = {}      # serial -> voo do USS (dict cru da resposta)
        self._last_poll = 0.0
        self._last_emit = 0.0
        self._warned = False
        print(f"[brutm_uss] BR-UTM Network Remote ID ativo (USS {BRUTM_URL}, "
              f"poll {POLL_S:.0f}s, bbox ±{BBOX_DEG}°)", flush=True)

    def _fetch(self):
        lamin, lamax = SITE_LAT - BBOX_DEG, SITE_LAT + BBOX_DEG
        lomin, lomax = SITE_LON - BBOX_DEG, SITE_LON + BBOX_DEG
        qs = urllib.parse.urlencode({"lamin": lamin, "lomin": lomin,
                                     "lamax": lamax, "lomax": lomax})
        req = urllib.request.Request(f"{BRUTM_URL}/uss/flights?{qs}",
                                     headers={"User-Agent": "sentinela-gateway"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.load(resp)

    def _poll_uss(self):
        try:
            payload = self._fetch()
        except Exception as e:  # USS indisponível — mantém cache e tenta depois
            if not self._warned:
                print(f"[brutm_uss] falha ao consultar USS ({e}); "
                      f"mantendo últimas posições e tentando de novo", flush=True)
                self._warned = True
            return
        self._warned = False
        cache = {}
        for f in payload.get("flights") or []:
            serial = f.get("serial")
            if serial:
                cache[serial] = f
        self._cache = cache
        print(f"[brutm_uss] {len(self._cache)} voo(s) autorizado(s) no bbox", flush=True)

    def poll(self):
        now = time.monotonic()
        if now - self._last_poll >= POLL_S:
            self._last_poll = now
            self._poll_uss()

        if now - self._last_emit < EMIT_INTERVAL_S or not self._cache:
            return []
        self._last_emit = now

        events = []
        for serial, f in self._cache.items():
            pos = f.get("position") or {}
            auth = f.get("authorization") or {}
            events.append({
                "sensor_id": SENSORS[0]["id"],
                "site_id": SITE_ID,
                "ts": _iso_now(),
                "kind": "detection",
                "source": "brutm_uss",
                "drone": {
                    "serial": serial,
                    "make_model": "(BR-UTM)",
                    "position": {
                        "lat": pos.get("lat"),
                        "lon": pos.get("lon"),
                        "alt_m": pos.get("alt_m"),
                    },
                    "speed_mps": f.get("speed_mps"),
                    "heading_deg": f.get("track_deg"),
                },
                "brutm": {
                    "authorized": True,
                    "ref": auth.get("ref"),
                    "valid_from": auth.get("valid_from"),
                    "valid_to": auth.get("valid_to"),
                },
                "raw_ref": "brutm_uss",
            })
        return events
