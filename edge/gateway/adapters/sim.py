"""Adapter simulador — gera detecções DJI DroneID como um sensor RF passivo geraria.

Roteiro em loop (rotação de 4 cenários):
  1. Drone intruso (blacklist) entra pelo nordeste, cruza o perímetro, paira
     sobre a zona crítica de tancagem e sai — visto pelos DOIS sensores do site
     (com RSSI diferente), para exercitar a deduplicação do Fusion.
  2. Drone da equipe de inspeção (whitelist) faz uma ronda dentro do perímetro,
     sem entrar na tancagem — deve aparecer no mapa com selo "autorizado" e
     não disparar alerta.
  3. Drone "dark" (protocolo desconhecido, SEM GPS): cruza o perímetro como o
     intruso. Alterna a cada rotação entre:
       - rf_direcional: cada sensor emite só o azimute (bearing_deg) + assinatura
         RF estável (rf_fingerprint) — o Fusion triangula e suaviza com Kalman.
       - radar: posição presente, sem serial — associação nearest-neighbor.
  4. (a cada 4ª rotação) Drone com autorização SARPAS: serial fixo
     DJI-SARPAS-DEMO-001 voando dentro do perímetro — o operador cadastra a
     autorização no painel e o selo vira "autorizado" via SARPAS.

Substituir este adapter por um leitor de SDR real não muda nada rio abaixo:
o contrato de evento (seção 3.1 do doc de arquitetura) é o mesmo.
"""
import math
import os
import random
import time

SITE_LAT = float(os.environ.get("SITE_LAT", "-22.7230"))
SITE_LON = float(os.environ.get("SITE_LON", "-47.1350"))
SITE_ID = os.environ.get("SITE_ID", "33333333-3333-3333-3333-333333333333")
SENSORS = [
    {"id": os.environ.get("SENSOR_ID_1", "44444444-4444-4444-4444-444444444441"), "lat": -22.7180, "lon": -47.1350},
    {"id": os.environ.get("SENSOR_ID_2", "44444444-4444-4444-4444-444444444442"), "lat": -22.7280, "lon": -47.1350},
]

M_PER_DEG_LAT = 111_320.0


def _offset(lat, lon, north_m, east_m):
    return (lat + north_m / M_PER_DEG_LAT,
            lon + east_m / (M_PER_DEG_LAT * math.cos(math.radians(lat))))


def _dist_m(lat1, lon1, lat2, lon2):
    dn = (lat2 - lat1) * M_PER_DEG_LAT
    de = (lon2 - lon1) * M_PER_DEG_LAT * math.cos(math.radians(lat1))
    return math.hypot(dn, de)


def _bearing_deg(lat1, lon1, lat2, lon2):
    """Azimute de (lat1,lon1) para (lat2,lon2): norte=0°, horário."""
    dn = (lat2 - lat1) * M_PER_DEG_LAT
    de = (lon2 - lon1) * M_PER_DEG_LAT * math.cos(math.radians(lat1))
    return (math.degrees(math.atan2(de, dn)) + 360) % 360


def _iso_now():
    return time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()) + f".{int((time.time() % 1) * 1000):03d}Z"


class _Flight:
    """Voo por waypoints com velocidade constante e pausas (loiter)."""

    def __init__(self, serial, make_model, waypoints, speed_mps, loiter_at=None, loiter_s=0, pilot=None):
        self.serial = serial
        self.make_model = make_model
        self.mode = "gps"          # gps | rf_direcional | radar (como o voo é "visto")
        self.fingerprint = None    # assinatura RF estável (voos dark rf_direcional)
        self.waypoints = waypoints
        self.speed = speed_mps
        self.loiter_at = loiter_at  # índice do waypoint onde paira
        self.loiter_s = loiter_s
        self.pilot = pilot
        self.leg = 0
        self.pos = waypoints[0]
        self.loiter_until = None
        self.done = False
        self.alt = random.uniform(60, 110)

    def step(self, dt):
        if self.done:
            return None
        now = time.monotonic()
        if self.loiter_until is not None:
            if now < self.loiter_until:
                return self._sample(0.0)
            self.loiter_until = None
        if self.leg + 1 >= len(self.waypoints):
            self.done = True
            return None
        tgt = self.waypoints[self.leg + 1]
        d = _dist_m(self.pos[0], self.pos[1], tgt[0], tgt[1])
        step_m = self.speed * dt
        if d <= step_m:
            self.pos = tgt
            self.leg += 1
            if self.loiter_at is not None and self.leg == self.loiter_at:
                self.loiter_until = now + self.loiter_s
        else:
            f = step_m / d
            self.pos = (self.pos[0] + (tgt[0] - self.pos[0]) * f,
                        self.pos[1] + (tgt[1] - self.pos[1]) * f)
        return self._sample(self.speed)

    def _sample(self, speed):
        tgt = self.waypoints[min(self.leg + 1, len(self.waypoints) - 1)]
        heading = (math.degrees(math.atan2(tgt[1] - self.pos[1], tgt[0] - self.pos[0])) + 360) % 360
        return {
            "serial": self.serial,
            "make_model": self.make_model,
            "lat": self.pos[0],
            "lon": self.pos[1],
            "alt_m": self.alt,
            "speed_mps": speed,
            "heading_deg": heading,
            "pilot": self.pilot,
        }


def _intruder():
    start = _offset(SITE_LAT, SITE_LON, 1800, 1500)   # ~2,3 km a NE
    tanque = _offset(SITE_LAT, SITE_LON, 0, -150)     # dentro da zona de tancagem
    exit_ = _offset(SITE_LAT, SITE_LON, -1500, 1800)
    pilot = _offset(SITE_LAT, SITE_LON, 2100, 1700)   # piloto parado perto do ponto de entrada
    return _Flight(
        serial="DJI-1581F5FKB233900A", make_model="DJI Mavic 3",
        waypoints=[start, _offset(SITE_LAT, SITE_LON, 600, 400), tanque, exit_],
        speed_mps=14.0, loiter_at=2, loiter_s=25,
        pilot={"lat": pilot[0], "lon": pilot[1]},
    )


def _inspecao():
    p1 = _offset(SITE_LAT, SITE_LON, 650, -600)
    p2 = _offset(SITE_LAT, SITE_LON, 650, 600)
    p3 = _offset(SITE_LAT, SITE_LON, -650, 600)
    p4 = _offset(SITE_LAT, SITE_LON, -650, -600)
    base = _offset(SITE_LAT, SITE_LON, 700, -650)
    return _Flight(
        serial="DJI-INSPECAO-001", make_model="DJI Mavic 3E",
        waypoints=[p1, p2, p3, p4, p1],
        speed_mps=10.0, pilot={"lat": base[0], "lon": base[1]},
    )


def _dark(mode):
    """Drone "dark": mesmo trajeto do intruso, mas sem DroneID/GPS decodificável.

    mode = "rf_direcional": só bearings por sensor + fingerprint RF estável.
    mode = "radar": posição presente (ex.: radar de vigilância), sem serial.
    """
    start = _offset(SITE_LAT, SITE_LON, 1800, 1500)
    tanque = _offset(SITE_LAT, SITE_LON, 0, -150)
    exit_ = _offset(SITE_LAT, SITE_LON, -1500, 1800)
    flight = _Flight(
        serial=None, make_model=None,
        waypoints=[start, _offset(SITE_LAT, SITE_LON, 600, 400), tanque, exit_],
        speed_mps=12.0, loiter_at=2, loiter_s=20,
    )
    flight.mode = mode
    if mode == "rf_direcional":
        # assinatura RF estável durante todo o voo (base da associação no Fusion)
        flight.fingerprint = f"FP-{random.getrandbits(40):010x}"
    return flight


def _sarpas_demo():
    """Drone com autorização SARPAS (cadastrada pelo operador no painel):
    voa dentro do perímetro com serial conhecido — sem autorização cadastrada
    aparece como "desconhecido"; com autorização válida, selo "autorizado"."""
    p1 = _offset(SITE_LAT, SITE_LON, 500, -400)
    p2 = _offset(SITE_LAT, SITE_LON, 500, 400)
    p3 = _offset(SITE_LAT, SITE_LON, -500, 400)
    p4 = _offset(SITE_LAT, SITE_LON, -500, -400)
    base = _offset(SITE_LAT, SITE_LON, 550, -450)
    return _Flight(
        serial="DJI-SARPAS-DEMO-001", make_model="DJI Matrice 350",
        waypoints=[p1, p2, p3, p4, p1],
        speed_mps=9.0, pilot={"lat": base[0], "lon": base[1]},
    )


class SimAdapter:
    def __init__(self):
        self._flights = []
        self._next_spawn = time.monotonic() + 2
        self._rotation = 0        # 0 intruso, 1 inspeção, 2 dark, 3 sarpas, repete
        self._dark_radar = False  # alterna rf_direcional <-> radar a cada voo dark
        self._last = time.monotonic()

    def _spawn(self):
        n = self._rotation % 4
        self._rotation += 1
        if n == 0:
            return _intruder()
        if n == 1:
            return _inspecao()
        if n == 2:
            mode = "radar" if self._dark_radar else "rf_direcional"
            self._dark_radar = not self._dark_radar
            return _dark(mode)
        return _sarpas_demo()

    def poll(self):
        """Retorna lista de eventos normalizados desde a última chamada."""
        now = time.monotonic()
        dt = now - self._last
        self._last = now

        if not self._flights and now >= self._next_spawn:
            flight = self._spawn()
            self._flights.append(flight)
            label = flight.serial or f"dark/{flight.mode}" + (f" {flight.fingerprint}" if flight.fingerprint else "")
            print(f"[sim] novo voo: {label}", flush=True)

        events = []
        for flight in list(self._flights):
            sample = flight.step(dt)
            if sample is None:
                self._flights.remove(flight)
                self._next_spawn = now + 15  # pausa entre voos
                print(f"[sim] voo encerrado: {flight.serial or 'dark/' + flight.mode}", flush=True)
                continue
            # Cada sensor ao alcance (<= 2,5 km) gera a sua própria detecção,
            # com RSSI proporcional à distância — é o que o Fusion deduplica.
            for sensor in SENSORS:
                d = _dist_m(sample["lat"], sample["lon"], sensor["lat"], sensor["lon"])
                if d > 2500:
                    continue
                rssi = -40 - 25 * math.log10(max(d, 1) / 10) + random.uniform(-2, 2)
                if flight.mode == "rf_direcional":
                    # sensor direcional: não decodifica GPS/serial — só azimute + fingerprint
                    bearing = (_bearing_deg(sensor["lat"], sensor["lon"], sample["lat"], sample["lon"])
                               + random.gauss(0, 2.0)) % 360
                    drone = {
                        "serial": None,
                        "make_model": None,
                        "position": None,
                        "rf_fingerprint": flight.fingerprint,
                        "bearing_deg": round(bearing, 2),
                        "rssi": round(rssi, 1),
                    }
                    source = "rf_direcional"
                elif flight.mode == "radar":
                    drone = {
                        "serial": None,
                        "make_model": None,
                        "position": {"lat": round(sample["lat"], 6), "lon": round(sample["lon"], 6),
                                     "alt_m": round(sample["alt_m"], 1)},
                        "rf_fingerprint": None,
                        "speed_mps": round(sample["speed_mps"], 1),
                        "heading_deg": round(sample["heading_deg"], 1),
                    }
                    source = "radar"
                else:
                    drone = {
                        "serial": sample["serial"],
                        "make_model": sample["make_model"],
                        "position": {"lat": round(sample["lat"], 6), "lon": round(sample["lon"], 6),
                                     "alt_m": round(sample["alt_m"], 1)},
                        "speed_mps": round(sample["speed_mps"], 1),
                        "heading_deg": round(sample["heading_deg"], 1),
                        "rssi": round(rssi, 1),
                    }
                    source = "dji_droneid"
                events.append({
                    "sensor_id": sensor["id"],
                    "site_id": SITE_ID,
                    "ts": _iso_now(),
                    "kind": "detection",
                    "source": source,
                    "drone": drone,
                    "pilot": sample["pilot"] if flight.mode == "gps" else None,
                    "raw_ref": None,
                })
        return events
