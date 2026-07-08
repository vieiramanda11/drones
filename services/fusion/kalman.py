"""Triangulação de bearings e filtro de Kalman (velocidade constante) — puro Python.

Usado pelo Fusion para trilhas de drones "dark": sensores direcionais fornecem
só o azimute; a interseção de duas retas dá um fix ruidoso e o Kalman
(estado [lat, lon, vlat, vlon]) suaviza a trilha e estima a incerteza.
Sem numpy de propósito: matrizes 4x4 em listas são suficientes e mantêm a
imagem enxuta.
"""
import math

M_PER_DEG_LAT = 111_320.0


# ---------- álgebra de matrizes (listas de listas) ----------

def mat_mul(a, b):
    n, k, m = len(a), len(b), len(b[0])
    return [[sum(a[i][x] * b[x][j] for x in range(k)) for j in range(m)] for i in range(n)]


def mat_add(a, b):
    return [[a[i][j] + b[i][j] for j in range(len(a[0]))] for i in range(len(a))]


def mat_sub(a, b):
    return [[a[i][j] - b[i][j] for j in range(len(a[0]))] for i in range(len(a))]


def mat_t(a):
    return [list(row) for row in zip(*a)]


def inv2(m):
    """Inversa de matriz 2x2 (None se singular)."""
    det = m[0][0] * m[1][1] - m[0][1] * m[1][0]
    if abs(det) < 1e-18:
        return None
    return [[m[1][1] / det, -m[0][1] / det], [-m[1][0] / det, m[0][0] / det]]


def eye(n):
    return [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]


# ---------- triangulação ----------

def triangulate(p1, bearing1_deg, p2, bearing2_deg, max_range_m=8000.0):
    """Interseção de duas retas de azimute (norte=0°, horário) a partir de dois
    sensores (lat, lon). Retorna (lat, lon) ou None (retas ~paralelas, fix
    atrás dos sensores ou fora de alcance plausível)."""
    lat0, lon0 = p1
    coslat = math.cos(math.radians(lat0))
    # sensor 2 em coordenadas locais (leste, norte) em metros relativo ao sensor 1
    e2 = (p2[1] - lon0) * M_PER_DEG_LAT * coslat
    n2 = (p2[0] - lat0) * M_PER_DEG_LAT
    b1, b2 = math.radians(bearing1_deg), math.radians(bearing2_deg)
    d1e, d1n = math.sin(b1), math.cos(b1)
    d2e, d2n = math.sin(b2), math.cos(b2)
    # resolve p1 + t1*d1 = p2 + t2*d2  (Cramer em [d1, -d2] [t1 t2]^T = p2-p1)
    det = d1e * (-d2n) - (-d2e) * d1n
    if abs(det) < 0.05:  # retas quase paralelas → geometria ruim, fix instável
        return None
    t1 = (e2 * (-d2n) - (-d2e) * n2) / det
    t2 = (d1e * n2 - e2 * d1n) / det
    if t1 <= 0 or t2 <= 0 or t1 > max_range_m or t2 > max_range_m:
        return None
    e, n = t1 * d1e, t1 * d1n
    return (lat0 + n / M_PER_DEG_LAT, lon0 + e / (M_PER_DEG_LAT * coslat))


# ---------- filtro de Kalman ----------

class KalmanCV:
    """Modelo de velocidade constante, estado x = [lat, lon, vlat, vlon]
    (graus e graus/s). Ruídos parametrizados em metros e convertidos."""

    def __init__(self, lat, lon, meas_std_m=60.0, accel_std_mps2=2.0, init_pos_std_m=80.0, init_vel_std_mps=15.0):
        self.m_lat = M_PER_DEG_LAT
        self.m_lon = M_PER_DEG_LAT * math.cos(math.radians(lat))
        self.x = [[lat], [lon], [0.0], [0.0]]
        p_lat, p_lon = (init_pos_std_m / self.m_lat) ** 2, (init_pos_std_m / self.m_lon) ** 2
        v_lat, v_lon = (init_vel_std_mps / self.m_lat) ** 2, (init_vel_std_mps / self.m_lon) ** 2
        self.P = [[p_lat, 0, 0, 0], [0, p_lon, 0, 0], [0, 0, v_lat, 0], [0, 0, 0, v_lon]]
        self.r_lat = (meas_std_m / self.m_lat) ** 2
        self.r_lon = (meas_std_m / self.m_lon) ** 2
        self.accel = accel_std_mps2

    def predict(self, dt):
        dt = max(0.02, min(dt, 3.0))
        F = [[1, 0, dt, 0], [0, 1, 0, dt], [0, 0, 1, 0], [0, 0, 0, 1]]
        # ruído de processo (aceleração branca, discretização padrão) por eixo
        q = []
        for scale in (self.m_lat, self.m_lon):
            a = (self.accel / scale) ** 2
            q.append((a * dt ** 4 / 4, a * dt ** 3 / 2, a * dt ** 2))
        Q = [[q[0][0], 0, q[0][1], 0],
             [0, q[1][0], 0, q[1][1]],
             [q[0][1], 0, q[0][2], 0],
             [0, q[1][1], 0, q[1][2]]]
        self.x = mat_mul(F, self.x)
        self.P = mat_add(mat_mul(mat_mul(F, self.P), mat_t(F)), Q)

    def update(self, lat, lon):
        # H = [[1,0,0,0],[0,1,0,0]] → S = P[0:2,0:2] + R
        S = [[self.P[0][0] + self.r_lat, self.P[0][1]],
             [self.P[1][0], self.P[1][1] + self.r_lon]]
        Si = inv2(S)
        if Si is None:
            return
        PHt = [[self.P[i][0], self.P[i][1]] for i in range(4)]  # 4x2
        K = mat_mul(PHt, Si)                                    # 4x2
        y = [[lat - self.x[0][0]], [lon - self.x[1][0]]]
        self.x = mat_add(self.x, mat_mul(K, y))
        KH = [[K[i][0], K[i][1], 0.0, 0.0] for i in range(4)]
        self.P = mat_mul(mat_sub(eye(4), KH), self.P)

    @property
    def lat(self):
        return self.x[0][0]

    @property
    def lon(self):
        return self.x[1][0]

    def speed_heading(self):
        vn = self.x[2][0] * self.m_lat   # m/s norte
        ve = self.x[3][0] * self.m_lon   # m/s leste
        speed = math.hypot(vn, ve)
        heading = (math.degrees(math.atan2(ve, vn)) + 360) % 360 if speed > 0.3 else None
        return speed, heading

    def precision_m(self):
        """Estimativa grosseira da incerteza de posição (1σ, metros):
        raiz do traço da covariância de posição convertida para metros."""
        var_m2 = self.P[0][0] * self.m_lat ** 2 + self.P[1][1] * self.m_lon ** 2
        return math.sqrt(max(var_m2, 0.0))
