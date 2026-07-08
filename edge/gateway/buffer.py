"""Buffer offline do gateway: fila em SQLite para não perder detecção sem link.

Presídio e refinaria têm internet instável — tudo que não confirma publicação
fica em disco e é reenviado ao reconectar (ver doc de arquitetura, seção 3.1).
"""
import json
import sqlite3
import threading


class DiskBuffer:
    def __init__(self, path="/data/buffer.sqlite"):
        self._lock = threading.Lock()
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._db.execute(
            "CREATE TABLE IF NOT EXISTS pending (id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL)"
        )
        self._db.commit()

    def push(self, event: dict):
        with self._lock:
            self._db.execute("INSERT INTO pending (payload) VALUES (?)", (json.dumps(event),))
            self._db.commit()

    def drain(self, limit=500):
        """Retorna até `limit` eventos pendentes como [(id, dict)]."""
        with self._lock:
            rows = self._db.execute(
                "SELECT id, payload FROM pending ORDER BY id LIMIT ?", (limit,)
            ).fetchall()
        return [(rid, json.loads(payload)) for rid, payload in rows]

    def ack(self, ids):
        if not ids:
            return
        with self._lock:
            self._db.executemany("DELETE FROM pending WHERE id = ?", [(i,) for i in ids])
            self._db.commit()

    def size(self):
        with self._lock:
            return self._db.execute("SELECT COUNT(*) FROM pending").fetchone()[0]
