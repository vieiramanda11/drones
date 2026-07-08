'use client'

// Drawer de detalhe do incidente: replay, ações e laudo (PDF + SHA-256).
import { Badge, Button, SEAL_LABEL } from '@designSystem/index'
import {
  useAckIncident,
  useCloseIncident,
  useGenerateReport,
  useIncident,
} from '@hooks/useIncidents'
import { userAtom } from '@store/auth'
import { flagsAtom } from '@store/flags'
import { apiDownload } from '@utils/api'
import { useAtomValue } from 'jotai'
import { useState } from 'react'
import { Replay } from './Replay'

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString('pt-BR') : '—')

export function IncidentDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const user = useAtomValue(userAtom)
  const flags = useAtomValue(flagsAtom)
  const { data } = useIncident(id)
  const ack = useAckIncident()
  const close = useCloseIncident()
  const generateReport = useGenerateReport()
  const [busy, setBusy] = useState(false)
  const canAct = user != null && ['admin', 'operador'].includes(user.papel)

  async function gerarLaudo() {
    setBusy(true)
    try {
      const r = await generateReport.mutateAsync(id)
      // baixa o PDF já com o token
      const blob = await apiDownload(`/api/reports/${r.report.id}/pdf`)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `laudo-${r.report.id}.pdf`
      a.click()
    } finally {
      setBusy(false)
    }
  }

  if (!data) return null
  const { incident, alerts, reports, sisant } = data

  return (
    <>
      <button
        type="button"
        aria-label="Fechar"
        className="fixed inset-0 z-[15] bg-black/50"
        onClick={onClose}
      />
      <div className="fixed top-0 right-0 bottom-0 z-20 w-[560px] max-w-[95vw] overflow-auto border-borda border-l bg-panel p-5">
        <Button variant="ghost" className="float-right" onClick={onClose}>
          ✕
        </Button>
        <h2 className="mt-0 mb-3 font-bold text-xl">Incidente</h2>
        <p className="mb-3 flex flex-wrap gap-1.5">
          <Badge variant={incident.autorizado}>{SEAL_LABEL[incident.autorizado]}</Badge>
          <Badge variant={incident.severidade_max}>{incident.severidade_max}</Badge>
          <Badge variant="neutro">{incident.status}</Badge>
        </p>
        <p className="mb-3 text-muted">
          Zona <b>{incident.geofence_nome}</b> · {incident.site_nome}
          <br />
          {fmt(incident.inicio)} → {fmt(incident.fim)}
          <br />
          {incident.make_model || 'modelo desconhecido'} ·{' '}
          <span className="font-mono text-xs">
            {incident.drone_serial || 'sem serial'}
          </span>
        </p>
        {flags?.sisant_enrichment && (
          <div className="mb-3 rounded-lg border border-borda bg-panel-2 p-3">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="font-semibold text-sm">Registro SISANT (ANAC)</span>
              {sisant ? (
                <Badge variant="autorizado">cadastrado</Badge>
              ) : (
                <Badge variant="nao_autorizado">não localizado no SISANT</Badge>
              )}
            </div>
            {sisant ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                <dt className="text-muted">Operador</dt>
                <dd>{sisant.operador}</dd>
                <dt className="text-muted">Modelo</dt>
                <dd>
                  {sisant.fabricante} {sisant.modelo}
                </dd>
                <dt className="text-muted">Tipo de uso</dt>
                <dd>{sisant.tipo_uso}</dd>
                <dt className="text-muted">Validade</dt>
                <dd>{sisant.validade}</dd>
                <dt className="text-muted">Código ANAC</dt>
                <dd className="font-mono">{sisant.codigo_aeronave}</dd>
              </dl>
            ) : (
              <p className="mt-0 mb-0 text-danger text-xs">
                Possível operação não cadastrada.
              </p>
            )}
          </div>
        )}
        {canAct && (
          <p className="mb-3 flex flex-wrap gap-2">
            {incident.status === 'aberto' && (
              <Button variant="ghost" onClick={() => ack.mutate(id)}>
                Reconhecer
              </Button>
            )}
            {incident.status !== 'encerrado' && (
              <Button variant="ghost" onClick={() => close.mutate(id)}>
                Encerrar
              </Button>
            )}
            <Button onClick={gerarLaudo} disabled={busy}>
              {busy ? 'Gerando…' : 'Gerar laudo (PDF)'}
            </Button>
          </p>
        )}
        <h3 className="mt-4 mb-2 font-semibold">Replay do voo</h3>
        <Replay incidentId={id} />
        <h3 className="mt-4 mb-2 font-semibold">Alertas emitidos ({alerts.length})</h3>
        {alerts.map((a, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: lista estática sem id
            key={i}
            className="mb-1.5 rounded-r-md border-danger border-l-[3px] bg-panel-2 px-2.5 py-1.5 text-xs"
          >
            <b>{a.canal}</b> → {a.destino || '—'}{' '}
            <Badge variant="neutro">{a.status_entrega}</Badge>
            <div className="text-muted">{fmt(a.enviado_em)}</div>
          </div>
        ))}
        {reports.length > 0 && (
          <>
            <h3 className="mt-4 mb-2 font-semibold">Laudos gerados</h3>
            {reports.map((r) => (
              <div
                key={r.id}
                className="mb-1.5 rounded-r-md border-ok border-l-[3px] bg-panel-2 px-2.5 py-1.5 text-xs"
              >
                {fmt(r.gerado_em)}
                <div className="font-mono text-muted">SHA-256: {r.sha256}</div>
              </div>
            ))}
          </>
        )}
      </div>
    </>
  )
}
