"""Gateway de borda: lê adapters, normaliza e publica na nuvem via MQTT (QoS 1).

Detecção que não confirma publicação vai para o buffer em disco e é reenviada
ao reconectar. O gateway SÓ publica — nunca recebe comando (detection-only
imposto na arquitetura; ver doc, seção 3.1).
"""
import json
import os
import time

import paho.mqtt.client as mqtt

from buffer import DiskBuffer
from adapters.adsb_sim import AdsbSimAdapter
from adapters.generic_json import GenericJsonAdapter
from adapters.sim import SimAdapter

MQTT_URL = os.environ.get("MQTT_URL", "mqtt://localhost:1883")
SITE_ID = os.environ.get("SITE_ID", "33333333-3333-3333-3333-333333333333")
INTERVAL_S = float(os.environ.get("SIM_INTERVAL_S", "0.5"))
BUFFER_PATH = os.environ.get("BUFFER_PATH", "/data/buffer.sqlite")

TOPIC = f"sites/{SITE_ID}/detections"


def parse_mqtt_url(url):
    hostport = url.split("://", 1)[-1]
    host, _, port = hostport.partition(":")
    return host, int(port or 1883)


def main():
    os.makedirs(os.path.dirname(BUFFER_PATH), exist_ok=True)
    buf = DiskBuffer(BUFFER_PATH)

    adapters = []
    if os.environ.get("SIM_ENABLED", "true").lower() == "true":
        adapters.append(SimAdapter())
    # Fonte de ADS-B: "sim" (helicóptero fictício) ou "opensky" (tráfego real).
    adsb_source = os.environ.get("ADSB_SOURCE", "sim").lower()
    adsb_on = os.environ.get("ADSB_SIM_ENABLED", os.environ.get("SIM_ENABLED", "true")).lower() == "true"
    if adsb_on:
        if adsb_source == "opensky":
            from adapters.adsb_opensky import AdsbOpenSkyAdapter
            adapters.append(AdsbOpenSkyAdapter())
        else:
            adapters.append(AdsbSimAdapter())
    # BR-UTM (Network Remote ID, ASTM F3411): feed de USS credenciado.
    if os.environ.get("BRUTM_ENABLED", "true").lower() == "true":
        from adapters.brutm_uss import BrutmUssAdapter
        adapters.append(BrutmUssAdapter())
    adapters.append(GenericJsonAdapter())

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"gateway-{SITE_ID[:8]}")
    connected = {"ok": False}

    def on_connect(cli, userdata, flags, reason_code, properties):
        connected["ok"] = reason_code == 0
        print(f"[gateway] MQTT conectado: {reason_code}", flush=True)

    def on_disconnect(cli, userdata, flags, reason_code, properties):
        connected["ok"] = False
        print(f"[gateway] MQTT desconectado: {reason_code}", flush=True)

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect

    host, port = parse_mqtt_url(MQTT_URL)
    while True:
        try:
            client.connect(host, port, keepalive=30)
            break
        except OSError as e:
            print(f"[gateway] broker indisponível ({e}); tentando de novo em 2s", flush=True)
            time.sleep(2)
    client.loop_start()

    def publish(event):
        """True se confirmado pelo broker."""
        if not connected["ok"]:
            return False
        info = client.publish(TOPIC, json.dumps(event), qos=1)
        try:
            info.wait_for_publish(timeout=3)
        except (ValueError, RuntimeError):
            return False
        return info.is_published()

    print(f"[gateway] publicando em {TOPIC}", flush=True)
    while True:
        started = time.monotonic()

        # 1) drena backlog offline primeiro (ordem de chegada)
        pending = buf.drain()
        if pending:
            sent = []
            for rid, event in pending:
                if publish(event):
                    sent.append(rid)
                else:
                    break
            buf.ack(sent)
            if sent:
                print(f"[gateway] backlog reenviado: {len(sent)} (restam {buf.size()})", flush=True)

        # 2) eventos novos dos adapters
        for adapter in adapters:
            for event in adapter.poll():
                event.setdefault("site_id", SITE_ID)
                if not publish(event):
                    buf.push(event)

        time.sleep(max(0.05, INTERVAL_S - (time.monotonic() - started)))


if __name__ == "__main__":
    main()
