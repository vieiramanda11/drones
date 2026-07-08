"""Adapter genérico: recebe eventos já no contrato normalizado via UDP (JSON por datagrama).

É o caminho de entrada para sensores comerciais de terceiros — o integrador
traduz a saída do sensor para o contrato da seção 3.1 e envia para esta porta.
"""
import json
import os
import socket


class GenericJsonAdapter:
    def __init__(self):
        port = int(os.environ.get("GENERIC_JSON_PORT", "5005"))
        self._sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self._sock.bind(("0.0.0.0", port))
        self._sock.setblocking(False)
        print(f"[generic_json] escutando UDP :{port}", flush=True)

    def poll(self):
        events = []
        while True:
            try:
                data, _ = self._sock.recvfrom(65535)
            except BlockingIOError:
                break
            try:
                events.append(json.loads(data.decode("utf-8")))
            except (ValueError, UnicodeDecodeError) as e:
                print(f"[generic_json] datagrama inválido descartado: {e}", flush=True)
        return events
