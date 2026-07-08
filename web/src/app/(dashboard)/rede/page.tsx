'use client'

// Busca nacional por serial: histórico do drone em toda a base (efeito de rede).
import { Badge, Button, Card, Input, SEAL_LABEL, Table } from '@designSystem/index'
import { useNetworkSearch } from '@hooks/useNetworkSearch'
import { type FormEvent, useState } from 'react'
import type { Seal } from '@/types/api'

const METODO_LABEL: Record<string, string> = {
  gps: 'GPS',
  triangulacao: 'Triangulação',
  radar: 'Radar',
}

function fmtData(value: string | null): string {
  return value ? new Date(value).toLocaleString('pt-BR') : '—'
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card className="min-w-[150px] flex-1">
      <div className="text-muted text-xs uppercase">{label}</div>
      <div className="mt-1 font-bold text-xl">{value}</div>
    </Card>
  )
}

export default function RedePage() {
  const [input, setInput] = useState('')
  const [serial, setSerial] = useState('')
  const { data, isFetching, error } = useNetworkSearch(serial)

  function search(e: FormEvent) {
    e.preventDefault()
    setSerial(input.trim())
  }

  return (
    <div className="mx-auto h-full max-w-[1100px] overflow-auto p-5">
      <h2 className="mt-0 mb-3 font-bold text-xl">Rede</h2>
      <p className="mb-4 text-muted">
        Efeito de rede: cada cliente novo enxerga reincidentes de toda a base — um
        drone visto em qualquer site alimenta o histórico nacional.
      </p>

      <Card className="mb-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={search}>
          <div className="min-w-[240px] flex-1">
            <Input
              label="Serial do drone"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="ex.: DJI-1581F5..."
            />
          </div>
          <div className="max-w-[140px] min-w-[110px] flex-1">
            <Button type="submit" fullWidth disabled={!input.trim() || isFetching}>
              {isFetching ? 'Buscando…' : 'Buscar'}
            </Button>
          </div>
        </form>
      </Card>

      {error != null && (
        <p className="text-danger">Não foi possível buscar esse serial agora.</p>
      )}

      {data && (
        <>
          <div className="mb-4 flex flex-wrap gap-3">
            <Metric label="Total de voos" value={String(data.total_voos)} />
            <Metric label="Sites distintos" value={String(data.sites_distintos)} />
            <Metric label="Não autorizados" value={String(data.nao_autorizados)} />
            <Metric label="Primeiro voo" value={fmtData(data.primeiro)} />
            <Metric label="Último voo" value={fmtData(data.ultimo)} />
          </div>

          {data.total_voos === 0 ? (
            <p className="text-muted">
              Nenhum voo registrado para <b className="font-mono">{serial}</b> em toda
              a base.
            </p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Selo</th>
                  <th>Método</th>
                  <th>Site</th>
                </tr>
              </thead>
              <tbody>
                {data.ocorrencias.map((o) => (
                  <tr key={`${o.quando}-${o.site}`}>
                    <td>{fmtData(o.quando)}</td>
                    <td>
                      <Badge variant={o.autorizado}>
                        {SEAL_LABEL[o.autorizado as Seal] ?? o.autorizado}
                      </Badge>
                    </td>
                    <td>{o.metodo ? (METODO_LABEL[o.metodo] ?? o.metodo) : '—'}</td>
                    <td
                      className={
                        o.site === 'Site de outro cliente' ? 'text-muted' : undefined
                      }
                    >
                      {o.site}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </>
      )}
    </div>
  )
}
