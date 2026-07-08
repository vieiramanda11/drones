'use client'

// Analytics do site: métricas agregadas e gráficos próprios (SVG/divs, sem lib
// externa), no estilo escuro da casa. Período selecionável (7/30/90 dias).
import { Badge, Button, Card, Table } from '@designSystem/index'
import { useAnalyticsSummary } from '@hooks/useAnalytics'
import { siteIdAtom } from '@store/site'
import { useAtomValue } from 'jotai'
import { useState } from 'react'
import type { AnalyticsSummary } from '@/types/api'

const PERIODOS = [7, 30, 90]

const METODO_COLOR: Record<string, string> = {
  gps: '#38bdf8',
  triangulacao: '#fbbf24',
  radar: '#a855f7',
}

const METODO_LABEL: Record<string, string> = {
  gps: 'GPS (Remote ID)',
  triangulacao: 'Triangulação RF',
  radar: 'Radar',
}

function fmtDia(dia: string): string {
  // 'YYYY-MM-DD...' -> 'DD/MM' sem sofrer com fuso horário
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="min-w-[160px] flex-1">
      <div className="text-muted text-xs uppercase">{label}</div>
      <div className="mt-1 font-bold text-2xl">{value}</div>
      {hint && <div className="mt-0.5 text-muted text-xs">{hint}</div>}
    </Card>
  )
}

// Barras verticais de voos por dia, empilhando não-autorizados em vermelho.
function DailyFlightsChart({ data }: { data: AnalyticsSummary['voos_por_dia'] }) {
  const max = Math.max(1, ...data.map((d) => d.total))
  return (
    <div>
      <div className="flex h-44 items-end gap-px">
        {data.map((d) => (
          <div
            key={d.dia}
            className="flex h-full min-w-0 flex-1 flex-col justify-end"
            title={`${fmtDia(d.dia)} — ${d.total} voos (${d.nao_autorizados} não autorizados)`}
          >
            {d.nao_autorizados > 0 && (
              <div
                className="w-full rounded-t-[2px] bg-danger"
                style={{ height: `${(d.nao_autorizados / max) * 100}%` }}
              />
            )}
            <div
              className={d.nao_autorizados > 0 ? 'w-full bg-accent/60' : 'w-full rounded-t-[2px] bg-accent/60'}
              style={{
                height: `${((d.total - d.nao_autorizados) / max) * 100}%`,
                minHeight: d.total > 0 ? 2 : 0,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-muted text-xs">
        <span>{data[0] ? fmtDia(data[0].dia) : ''}</span>
        <span>{data.at(-1) ? fmtDia(data.at(-1)!.dia) : ''}</span>
      </div>
      <div className="mt-2 flex gap-4 text-muted text-xs">
        <span>
          <span className="mr-1.5 inline-block size-2.5 rounded-sm bg-accent/60" />
          Voos
        </span>
        <span>
          <span className="mr-1.5 inline-block size-2.5 rounded-sm bg-danger" />
          Não autorizados
        </span>
      </div>
    </div>
  )
}

// Barras por hora do dia (0–23), preenchendo horas sem voo.
function HourlyChart({ data }: { data: AnalyticsSummary['horas_pico'] }) {
  const byHour = new Map(data.map((h) => [h.hora, h.total]))
  const hours = Array.from({ length: 24 }, (_, h) => byHour.get(h) ?? 0)
  const max = Math.max(1, ...hours)
  return (
    <div>
      <div className="flex h-32 items-end gap-px">
        {hours.map((total, h) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: índice = hora do dia
            key={h}
            className="flex h-full min-w-0 flex-1 flex-col justify-end"
            title={`${String(h).padStart(2, '0')}h — ${total} voos`}
          >
            <div
              className="w-full rounded-t-[2px] bg-accent/60"
              style={{ height: `${(total / max) * 100}%`, minHeight: total > 0 ? 2 : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-muted text-xs">
        {[0, 6, 12, 18, 23].map((h) => (
          <span key={h}>{h}h</span>
        ))}
      </div>
    </div>
  )
}

// Barra horizontal com rótulo e valor (ranking de zonas / métodos).
function HBar({
  label,
  value,
  max,
  color,
}: {
  label: string
  value: number
  max: number
  color: string
}) {
  return (
    <div className="mb-2.5">
      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
        <span className="truncate">{label}</span>
        <span className="text-muted">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-panel-2">
        <div
          className="h-full rounded-full"
          style={{ width: `${(value / Math.max(1, max)) * 100}%`, background: color }}
        />
      </div>
    </div>
  )
}

export default function AnalyticsPage() {
  const siteId = useAtomValue(siteIdAtom)
  const [days, setDays] = useState(30)
  const { data, isLoading } = useAnalyticsSummary(siteId, days)

  const totalVoos = data?.voos_por_dia.reduce((acc, d) => acc + d.total, 0) ?? 0
  const totalNao = data?.voos_por_dia.reduce((acc, d) => acc + d.nao_autorizados, 0) ?? 0
  const pctNao = totalVoos > 0 ? Math.round((totalNao / totalVoos) * 100) : 0
  const maxZona = Math.max(1, ...(data?.zonas ?? []).map((z) => z.violacoes))
  const maxMetodo = Math.max(1, ...(data?.metodo ?? []).map((m) => m.total))

  return (
    <div className="mx-auto h-full max-w-[1100px] overflow-auto p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="m-0 font-bold text-xl">Analytics</h2>
        <div className="flex gap-1.5">
          {PERIODOS.map((d) => (
            <Button
              key={d}
              size="sm"
              variant={d === days ? 'primary' : 'ghost'}
              onClick={() => setDays(d)}
            >
              {d} dias
            </Button>
          ))}
        </div>
      </div>

      {isLoading && <p className="text-muted">Carregando métricas…</p>}

      {data && (
        <>
          <div className="mb-4 flex flex-wrap gap-3">
            <MetricCard label="Total de voos" value={String(totalVoos)} hint={`últimos ${days} dias`} />
            <MetricCard
              label="Não autorizados"
              value={`${pctNao}%`}
              hint={`${totalNao} de ${totalVoos} voos`}
            />
            <MetricCard
              label="Altitude média"
              value={data.altitude.media_m != null ? `${Math.round(data.altitude.media_m)} m` : '—'}
            />
            <MetricCard
              label="Altitude máxima"
              value={data.altitude.max_m != null ? `${Math.round(data.altitude.max_m)} m` : '—'}
            />
          </div>

          <Card className="mb-4">
            <h3 className="mt-0 mb-3 text-muted text-xs uppercase">Voos por dia</h3>
            {data.voos_por_dia.length === 0 ? (
              <p className="m-0 text-muted">Sem voos no período.</p>
            ) : (
              <DailyFlightsChart data={data.voos_por_dia} />
            )}
          </Card>

          <div className="mb-4 grid gap-4 md:grid-cols-2">
            <Card>
              <h3 className="mt-0 mb-3 text-muted text-xs uppercase">
                Horas de pico (voos por hora do dia)
              </h3>
              <HourlyChart data={data.horas_pico} />
            </Card>
            <Card>
              <h3 className="mt-0 mb-3 text-muted text-xs uppercase">
                Método de detecção
              </h3>
              {data.metodo.length === 0 && (
                <p className="m-0 text-muted">Sem detecções no período.</p>
              )}
              {data.metodo.map((m) => (
                <HBar
                  key={m.metodo}
                  label={METODO_LABEL[m.metodo] ?? m.metodo}
                  value={m.total}
                  max={maxMetodo}
                  color={METODO_COLOR[m.metodo] ?? '#8b9bb8'}
                />
              ))}
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h3 className="mt-0 mb-3 text-muted text-xs uppercase">
                Zonas mais violadas
              </h3>
              {data.zonas.length === 0 && (
                <p className="m-0 text-muted">Nenhuma violação no período.</p>
              )}
              {data.zonas.map((z) => (
                <HBar
                  key={z.nome}
                  label={z.nome}
                  value={z.violacoes}
                  max={maxZona}
                  color="#f43f5e"
                />
              ))}
            </Card>
            <Card>
              <h3 className="mt-0 mb-3 text-muted text-xs uppercase">Reincidentes</h3>
              {data.reincidentes.length === 0 ? (
                <p className="m-0 text-muted">Nenhum reincidente no período.</p>
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <th>Serial</th>
                      <th>Voos</th>
                      <th>Último</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.reincidentes.map((r) => (
                      <tr key={r.drone_serial}>
                        <td className="font-mono text-xs">{r.drone_serial}</td>
                        <td>
                          <Badge variant={r.voos >= 3 ? 'nao_autorizado' : 'neutro'}>
                            {r.voos}
                          </Badge>
                        </td>
                        <td className="text-muted text-xs">
                          {new Date(r.ultimo).toLocaleString('pt-BR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
