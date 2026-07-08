"""Adapter simulador de ADS-B — tráfego tripulado cooperativo (1090ES).

A cada ciclo (~90 s de pausa entre voos) um helicóptero cruza a região a
~500 m AGL / 50 m/s, emitindo posições a 1 Hz no contrato `kind: "adsb"`.
O Fusion trata esse tráfego separado das trilhas de drone: sem geofence,
sem incidente — só contexto no mapa ao vivo (deconflito visual).

Substituir por um receptor real (dump1090/readsb via SDR) mantém o contrato.
"""
import time

from adapters.sim import SENSORS, SITE_ID, SITE_LAT, SITE_LON, _bearing_deg, _dist_m, _iso_now, _offset

AIRCRAFT = {"icao24": "E48F2A", "callsign": "PT-HEL", "tipo": "helicoptero"}
SPEED_MPS = 50.0
ALT_M = 500.0
PAUSE_S = 90.0
EMIT_INTERVAL_S = 1.0


class AdsbSimAdapter:
    def __init__(self):
        self._flight = None          # {"pos": (lat, lon), "end": (lat, lon), "heading": deg}
        self._next_spawn = time.monotonic() + 20
        self._last_step = time.monotonic()
        self._last_emit = 0.0
        print("[adsb_sim] simulador ADS-B ativo (PT-HEL a cada ~90s)", flush=True)

    def _spawn(self):
        start = _offset(SITE_LAT, SITE_LON, -2000, -2500)  # SW
        end = _offset(SITE_LAT, SITE_LON, 2000, 2500)      # NE
        self._flight = {
            "pos": start,
            "end": end,
            "heading": _bearing_deg(start[0], start[1], end[0], end[1]),
        }
        print(f"[adsb_sim] {AIRCRAFT['callsign']} entrando na região", flush=True)

    def poll(self):
        now = time.monotonic()
        dt = now - self._last_step
        self._last_step = now

        if self._flight is None:
            if now >= self._next_spawn:
                self._spawn()
            else:
                return []

        f = self._flight
        lat, lon = f["pos"]
        elat, elon = f["end"]
        remaining = _dist_m(lat, lon, elat, elon)
        step = SPEED_MPS * dt
        if step >= remaining:
            self._flight = None
            self._next_spawn = now + PAUSE_S
            print(f"[adsb_sim] {AIRCRAFT['callsign']} saiu da região", flush=True)
            return []
        frac = step / remaining
        f["pos"] = (lat + (elat - lat) * frac, lon + (elon - lon) * frac)

        if now - self._last_emit < EMIT_INTERVAL_S:
            return []
        self._last_emit = now
        return [{
            "sensor_id": SENSORS[0]["id"],
            "site_id": SITE_ID,
            "ts": _iso_now(),
            "kind": "adsb",
            "source": "adsb",
            "aircraft": dict(AIRCRAFT),
            "position": {"lat": round(f["pos"][0], 6), "lon": round(f["pos"][1], 6), "alt_m": ALT_M},
            "speed_mps": SPEED_MPS,
            "heading_deg": round(f["heading"], 1),
            "raw_ref": None,
        }]
