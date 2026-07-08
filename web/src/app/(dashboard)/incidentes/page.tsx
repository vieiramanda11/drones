'use client'

// Histórico de incidentes com replay do voo e geração de laudo (PDF + SHA-256).
import { IncidentDetail } from '@components/incidents/IncidentDetail'
import { Badge, SEAL_LABEL, Select, Table } from '@designSystem/index'
import { useIncidents } from '@hooks/useIncidents'
import { useState } from 'react'

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString('pt-BR') : '—')

export default function IncidentsPage() {
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const { data: incidents = [] } = useIncidents(status)

  return (
    <div className="mx-auto h-full max-w-[1100px] overflow-auto p-5">
      <h2 className="mt-0 mb-4 font-bold text-xl">Incidentes</h2>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="max-w-[220px] flex-1">
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="aberto">Abertos</option>
            <option value="reconhecido">Reconhecidos</option>
            <option value="encerrado">Encerrados</option>
          </Select>
        </div>
      </div>
      <Table>
        <thead>
          <tr>
            <th>Início</th>
            <th>Zona</th>
            <th>Drone</th>
            <th>Selo</th>
            <th>Severidade</th>
            <th>Status</th>
            <th>Alertas</th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((i) => (
            <tr
              key={i.id}
              className="cursor-pointer"
              onClick={() => setSelected(i.id)}
            >
              <td>{fmt(i.inicio)}</td>
              <td>{i.geofence_nome}</td>
              <td>{i.drone_serial || i.make_model || '—'}</td>
              <td>
                <Badge variant={i.autorizado}>{SEAL_LABEL[i.autorizado]}</Badge>
              </td>
              <td>
                <Badge variant={i.severidade_max}>{i.severidade_max}</Badge>
              </td>
              <td>{i.status}</td>
              <td>{i.n_alertas}</td>
            </tr>
          ))}
          {incidents.length === 0 && (
            <tr>
              <td colSpan={7} className="text-muted">
                Nenhum incidente registrado ainda.
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      {selected && (
        <IncidentDetail id={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}
