"""Correlação SARPAS assistida (v2).

O operador cadastra no painel a autorização SARPAS emitida (serial do drone,
área circular centro+raio e janela de tempo). O Config do Fusion carrega a
tabela sarpas_authorizations no mesmo refresh periódico e este módulo responde
se uma detecção casa com alguma autorização vigente — mantendo a ordem do selo
watchlist > SARPAS > FRZ. (Futuro: integração automática BR-UTM / Network
Remote ID, ASTM F3411, sem mudar o Fusion.)
"""
import math

M_PER_DEG_LAT = 111_320.0


def _dist_m(lat1, lon1, lat2, lon2):
    dn = (lat2 - lat1) * M_PER_DEG_LAT
    de = (lon2 - lon1) * M_PER_DEG_LAT * math.cos(math.radians(lat1))
    return math.hypot(dn, de)


def check_authorization(serial, lat, lon, ts, auths):
    """Retorna 'autorizado' | None (sem informação).

    auths: lista de autorizações do tenant, dicts com drone_serial,
    centro_lat, centro_lon, raio_m, inicio, fim (datetimes tz-aware).
    """
    if not serial or lat is None or lon is None or not auths:
        return None
    for a in auths:
        if a["drone_serial"] != serial:
            continue
        if not (a["inicio"] <= ts <= a["fim"]):
            continue
        if _dist_m(lat, lon, a["centro_lat"], a["centro_lon"]) <= a["raio_m"]:
            return "autorizado"
    return None
