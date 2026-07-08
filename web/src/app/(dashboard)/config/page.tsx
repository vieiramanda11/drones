'use client'

// Configurações de integração: webhooks assinados (HMAC) e autorizações SARPAS
// (área + janela em que um serial ganha o selo Autorizado). Admin e operador.
import { Badge, Button, Card, Input, Table } from '@designSystem/index'
import { useFlags, useSetFlag } from '@hooks/useFlags'
import { useAddSarpas, useRemoveSarpas, useSarpas } from '@hooks/useSarpas'
import { useAddWebhook, useRemoveWebhook, useWebhooks } from '@hooks/useWebhooks'
import { userAtom } from '@store/auth'
import { useAtomValue } from 'jotai'
import { type FormEvent, useState } from 'react'
import type { FlagKey } from '@/types/api'

function fmtData(value?: string | null): string {
  return value ? new Date(value).toLocaleString('pt-BR') : '—'
}

// ------------------------------------------------------------------ Webhooks

function WebhooksSection() {
  const { data: webhooks = [] } = useWebhooks()
  const addWebhook = useAddWebhook()
  const removeWebhook = useRemoveWebhook()
  const [url, setUrl] = useState('')
  const [eventos, setEventos] = useState('')
  const [newSecret, setNewSecret] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!url.trim()) return
    const eventosList = eventos
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const created = await addWebhook.mutateAsync({
      url: url.trim(),
      ...(eventosList.length > 0 ? { eventos: eventosList } : {}),
    })
    setNewSecret(created.secret ?? null)
    setCopied(false)
    setUrl('')
    setEventos('')
  }

  async function copySecret() {
    if (!newSecret) return
    await navigator.clipboard.writeText(newSecret)
    setCopied(true)
  }

  return (
    <section className="mb-8">
      <h3 className="mt-0 mb-1 font-bold text-base">Webhooks</h3>
      <p className="mt-0 mb-3 text-muted">
        Receba eventos (incidentes, alertas) no seu sistema. Cada entrega é assinada
        com o secret do webhook.
      </p>

      {newSecret && (
        <div className="mb-3 rounded-lg border border-warn/50 bg-warn/10 p-3">
          <div className="mb-1 font-semibold text-sm text-warn">
            Secret do webhook — copie agora, não será mostrado de novo.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-panel-2 px-2 py-1 font-mono text-xs">
              {newSecret}
            </code>
            <Button size="sm" variant="ghost" onClick={copySecret}>
              {copied ? 'copiado ✓' : 'copiar'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setNewSecret(null)}>
              fechar
            </Button>
          </div>
        </div>
      )}

      <Card className="mb-3">
        <form className="flex flex-wrap items-end gap-3" onSubmit={add}>
          <div className="min-w-[240px] flex-2">
            <Input
              label="URL de destino"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://seu-sistema.com/hooks/sentinela"
            />
          </div>
          <div className="min-w-[180px] flex-1">
            <Input
              label="Eventos (separados por vírgula, vazio = todos)"
              value={eventos}
              onChange={(e) => setEventos(e.target.value)}
              placeholder="incident_open, alert"
            />
          </div>
          <div className="max-w-[120px] min-w-[100px] flex-1">
            <Button type="submit" fullWidth disabled={addWebhook.isPending}>
              Criar
            </Button>
          </div>
        </form>
      </Card>

      <Table>
        <thead>
          <tr>
            <th>URL</th>
            <th>Eventos</th>
            <th>Secret</th>
            <th>Status</th>
            {/* biome-ignore lint/a11y: coluna de ações sem título */}
            <th />
          </tr>
        </thead>
        <tbody>
          {webhooks.length === 0 && (
            <tr>
              <td colSpan={5} className="text-muted">
                Nenhum webhook configurado.
              </td>
            </tr>
          )}
          {webhooks.map((w) => (
            <tr key={w.id}>
              <td className="break-all font-mono text-xs">{w.url}</td>
              <td className="text-xs">
                {w.eventos && w.eventos.length > 0 ? w.eventos.join(', ') : 'todos'}
              </td>
              <td className="font-mono text-muted text-xs">{w.secret ?? '•••'}</td>
              <td>
                <Badge variant={w.ativo === false ? 'nao_autorizado' : 'autorizado'}>
                  {w.ativo === false ? 'inativo' : 'ativo'}
                </Badge>
              </td>
              <td>
                <Button variant="ghost" onClick={() => removeWebhook.mutate(w.id)}>
                  remover
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  )
}

// --------------------------------------------------------------------- SARPAS

const SARPAS_FORM_INICIAL = {
  drone_serial: '',
  codigo_sarpas: '',
  descricao: '',
  centro_lat: '',
  centro_lon: '',
  raio_m: '',
  inicio: '',
  fim: '',
}

function SarpasSection() {
  const { data: sarpas = [] } = useSarpas()
  const addSarpas = useAddSarpas()
  const removeSarpas = useRemoveSarpas()
  const [form, setForm] = useState(SARPAS_FORM_INICIAL)

  function set(field: keyof typeof SARPAS_FORM_INICIAL) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }))
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!form.drone_serial || !form.centro_lat || !form.centro_lon) return
    if (!form.inicio || !form.fim) return
    await addSarpas.mutateAsync({
      drone_serial: form.drone_serial.trim(),
      ...(form.codigo_sarpas ? { codigo_sarpas: form.codigo_sarpas.trim() } : {}),
      ...(form.descricao ? { descricao: form.descricao.trim() } : {}),
      centro_lat: Number(form.centro_lat),
      centro_lon: Number(form.centro_lon),
      ...(form.raio_m ? { raio_m: Number(form.raio_m) } : {}),
      inicio: new Date(form.inicio).toISOString(),
      fim: new Date(form.fim).toISOString(),
    })
    setForm(SARPAS_FORM_INICIAL)
  }

  return (
    <section>
      <h3 className="mt-0 mb-1 font-bold text-base">Autorizações SARPAS</h3>
      <p className="mt-0 mb-3 text-muted">
        Detecções deste serial dentro da área/janela ganham selo{' '}
        <Badge variant="autorizado">Autorizado</Badge>.
      </p>

      <Card className="mb-3">
        <form className="flex flex-wrap items-end gap-3" onSubmit={add}>
          <div className="min-w-[160px] flex-1">
            <Input
              label="Serial do drone"
              value={form.drone_serial}
              onChange={set('drone_serial')}
              placeholder="ex.: DJI-1581F5..."
            />
          </div>
          <div className="min-w-[140px] flex-1">
            <Input
              label="Código SARPAS"
              value={form.codigo_sarpas}
              onChange={set('codigo_sarpas')}
              placeholder="ex.: SARPAS-2026-001"
            />
          </div>
          <div className="min-w-[160px] flex-2">
            <Input
              label="Descrição"
              value={form.descricao}
              onChange={set('descricao')}
              placeholder="ex.: inspeção predial autorizada"
            />
          </div>
          <div className="max-w-[140px] min-w-[110px] flex-1">
            <Input
              label="Centro (lat)"
              type="number"
              step="any"
              value={form.centro_lat}
              onChange={set('centro_lat')}
              placeholder="-22.7230"
            />
          </div>
          <div className="max-w-[140px] min-w-[110px] flex-1">
            <Input
              label="Centro (lon)"
              type="number"
              step="any"
              value={form.centro_lon}
              onChange={set('centro_lon')}
              placeholder="-47.1350"
            />
          </div>
          <div className="max-w-[120px] min-w-[90px] flex-1">
            <Input
              label="Raio (m)"
              type="number"
              min={1}
              value={form.raio_m}
              onChange={set('raio_m')}
              placeholder="500"
            />
          </div>
          <div className="min-w-[190px] flex-1">
            <Input
              label="Início"
              type="datetime-local"
              value={form.inicio}
              onChange={set('inicio')}
            />
          </div>
          <div className="min-w-[190px] flex-1">
            <Input
              label="Fim"
              type="datetime-local"
              value={form.fim}
              onChange={set('fim')}
            />
          </div>
          <div className="max-w-[130px] min-w-[100px] flex-1">
            <Button type="submit" fullWidth disabled={addSarpas.isPending}>
              Adicionar
            </Button>
          </div>
        </form>
      </Card>

      <Table>
        <thead>
          <tr>
            <th>Serial</th>
            <th>Código</th>
            <th>Descrição</th>
            <th>Centro / raio</th>
            <th>Janela</th>
            {/* biome-ignore lint/a11y: coluna de ações sem título */}
            <th />
          </tr>
        </thead>
        <tbody>
          {sarpas.length === 0 && (
            <tr>
              <td colSpan={6} className="text-muted">
                Nenhuma autorização cadastrada.
              </td>
            </tr>
          )}
          {sarpas.map((s) => (
            <tr key={s.id}>
              <td className="font-mono text-xs">{s.drone_serial}</td>
              <td className="font-mono text-xs">{s.codigo_sarpas ?? '—'}</td>
              <td>{s.descricao ?? '—'}</td>
              <td className="text-xs">
                {s.centro_lat.toFixed(4)}, {s.centro_lon.toFixed(4)}
                {s.raio_m != null ? ` · ${s.raio_m} m` : ''}
              </td>
              <td className="text-xs">
                {fmtData(s.inicio)} → {fmtData(s.fim)}
              </td>
              <td>
                <Button variant="ghost" onClick={() => removeSarpas.mutate(s.id)}>
                  remover
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  )
}

// ------------------------------------------------------- Recursos (flags)

const FLAG_META: { chave: FlagKey; titulo: string; descricao: string }[] = [
  {
    chave: 'map_dark',
    titulo: 'Mapa base escuro',
    descricao: 'Disponibiliza o base map escuro (CARTO) no seletor de mapas.',
  },
  {
    chave: 'map_satellite',
    titulo: 'Mapa base satélite',
    descricao: 'Disponibiliza o base map de satélite (Esri) no seletor de mapas.',
  },
  {
    chave: 'map_provider_maptiler',
    titulo: 'Provedor MapTiler',
    descricao:
      'Habilita os mapas vetoriais do MapTiler (requer chave configurada no build).',
  },
  {
    chave: 'adsb_traffic',
    titulo: 'Tráfego tripulado (ADS-B)',
    descricao: 'Exibe aeronaves tripuladas próximas no mapa ao vivo.',
  },
  {
    chave: 'sisant_enrichment',
    titulo: 'Enriquecimento SISANT (ANAC)',
    descricao: 'Consulta o cadastro SISANT e exibe o registro no detalhe do incidente.',
  },
]

function FlagsSection() {
  const { data: flags } = useFlags()
  const setFlag = useSetFlag()

  return (
    <section className="mb-8">
      <h3 className="mt-0 mb-1 font-bold text-base">Recursos (feature flags)</h3>
      <p className="mt-0 mb-3 text-muted">
        Ative ou desative recursos deste tenant. As mudanças refletem
        imediatamente nas telas.
      </p>

      <Card>
        <div className="flex flex-col gap-3">
          {FLAG_META.map((f) => {
            const valor = flags?.[f.chave] ?? false
            return (
              <label
                key={f.chave}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-borda bg-panel-2 px-3 py-2.5"
              >
                <input
                  type="checkbox"
                  className="mt-0.5 w-auto accent-(--color-accent)"
                  checked={valor}
                  disabled={!flags || setFlag.isPending}
                  onChange={(e) =>
                    setFlag.mutate({ chave: f.chave, valor: e.target.checked })
                  }
                />
                <span className="flex-1">
                  <span className="font-semibold text-sm">{f.titulo}</span>
                  <span className="block text-muted text-xs">{f.descricao}</span>
                </span>
                <Badge variant={valor ? 'autorizado' : 'neutro'}>
                  {valor ? 'ativo' : 'inativo'}
                </Badge>
              </label>
            )
          })}
        </div>
      </Card>
    </section>
  )
}

export default function ConfigPage() {
  const user = useAtomValue(userAtom)
  const canEdit = user != null && ['admin', 'operador'].includes(user.papel)
  const isAdmin = user?.papel === 'admin'

  if (!canEdit) {
    return (
      <div className="mx-auto h-full max-w-[1100px] overflow-auto p-5">
        <h2 className="mt-0 mb-3 font-bold text-xl">Config</h2>
        <p className="text-muted">
          Acesso restrito — apenas admin e operador podem gerenciar integrações.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto h-full max-w-[1100px] overflow-auto p-5">
      <h2 className="mt-0 mb-4 font-bold text-xl">Config</h2>
      {isAdmin && <FlagsSection />}
      <WebhooksSection />
      <SarpasSection />
    </div>
  )
}
