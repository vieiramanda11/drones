'use client'

// Saúde dos sensores do site (refresh automático a cada 10 s).
import { Badge, Table } from '@designSystem/index'
import { useSensors } from '@hooks/useSensors'

export default function SensorsPage() {
  const { data: sensors = [] } = useSensors()

  return (
    <div className="mx-auto h-full max-w-[1100px] overflow-auto p-5">
      <h2 className="mt-0 mb-4 font-bold text-xl">Sensores</h2>
      <Table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Tipo</th>
            <th>Modelo</th>
            <th>Fonte</th>
            <th>Status</th>
            <th>Última leitura</th>
          </tr>
        </thead>
        <tbody>
          {sensors.map((s) => (
            <tr key={s.id}>
              <td>{s.nome}</td>
              <td>{s.tipo}</td>
              <td>{s.modelo}</td>
              <td className="font-mono text-xs">{s.source}</td>
              <td>
                <Badge
                  variant={s.status === 'online' ? 'autorizado' : 'nao_autorizado'}
                >
                  {s.status}
                </Badge>
              </td>
              <td>
                {s.ultima_leitura
                  ? new Date(s.ultima_leitura).toLocaleString('pt-BR')
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="mt-4 text-muted">
        Sensores de terceiros entram pelo adapter genérico do gateway (JSON normalizado
        via UDP) — nenhuma mudança no núcleo é necessária.
      </p>
    </div>
  )
}
