'use client'

// Configurações de integração: webhooks assinados (HMAC) e autorizações SARPAS
// (área + janela em que um serial ganha o selo Autorizado). Admin e operador.
import { Badge, Button, Card, Input, Select, Table } from '@designSystem/index'
import { useDeceaStatus, useNotams, useSyncDecea } from '@hooks/useDecea'
import { useFlags, useSetFlag } from '@hooks/useFlags'
import { useFrz, useImportFrz, useRemoveFrz } from '@hooks/useFrz'
import {
  useAddNotifTarget,
  useNotifTargets,
  useRemoveNotifTarget,
  useSetNotifTargetActive,
  useTestAlert,
} from '@hooks/useNotifications'
import { useAddSarpas, useRemoveSarpas, useSarpas } from '@hooks/useSarpas'
import { useAddWebhook, useRemoveWebhook, useWebhooks } from '@hooks/useWebhooks'
import { userAtom } from '@store/auth'
import { useAtomValue } from 'jotai'
import { type FormEvent, useState } from 'react'
import type { FlagKey, NotifCanal } from '@/types/api'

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

// ------------------------------------------------------------------------ FRZ

function FrzSection() {
  const { data: frz = [] } = useFrz()
  const importFrz = useImportFrz()
  const removeFrz = useRemoveFrz()
  const [texto, setTexto] = useState('')
  const [fonte, setFonte] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  async function importar() {
    setErro(null)
    setOk(null)
    let geojson: unknown
    try {
      geojson = JSON.parse(texto)
    } catch {
      setErro('GeoJSON inválido — verifique o JSON colado.')
      return
    }
    try {
      const res = await importFrz.mutateAsync({
        geojson,
        ...(fonte.trim() ? { fonte: fonte.trim() } : {}),
      })
      setOk(`${res.importados} FRZ(s) importada(s).`)
      setTexto('')
      setFonte('')
    } catch {
      setErro('Falha ao importar — confira o FeatureCollection e as permissões.')
    }
  }

  return (
    <section className="mb-8">
      <h3 className="mt-0 mb-1 font-bold text-base">Zonas de restrição (FRZ)</h3>
      <p className="mt-0 mb-3 text-muted">
        Zonas onde o voo é proibido/restrito por norma. Importe FRZs reais colando
        um FeatureCollection GeoJSON (features de Polygon).
      </p>

      <Card className="mb-3">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-sm">Importar GeoJSON</span>
            <textarea
              className="min-h-[120px] rounded-lg border border-borda bg-panel-2 px-3 py-2 font-mono text-xs"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder='{"type":"FeatureCollection","features":[...]}'
            />
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1">
              <Input
                label="Fonte (opcional)"
                value={fonte}
                onChange={(e) => setFonte(e.target.value)}
                placeholder="ex.: ICA 100-40"
              />
            </div>
            <div className="max-w-[140px] min-w-[110px] flex-1">
              <Button
                type="button"
                fullWidth
                disabled={!texto.trim() || importFrz.isPending}
                onClick={importar}
              >
                Importar
              </Button>
            </div>
          </div>
          {erro && <div className="text-danger text-sm">{erro}</div>}
          {ok && (
            <div className="text-sm" style={{ color: 'var(--color-accent)' }}>
              {ok}
            </div>
          )}
        </div>
      </Card>

      <Table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Categoria</th>
            <th>Fonte</th>
            {/* biome-ignore lint/a11y: coluna de ações sem título */}
            <th />
          </tr>
        </thead>
        <tbody>
          {frz.length === 0 && (
            <tr>
              <td colSpan={4} className="text-muted">
                Nenhuma FRZ cadastrada.
              </td>
            </tr>
          )}
          {frz.map((z) => (
            <tr key={z.id ?? z.nome}>
              <td>{z.nome}</td>
              <td className="text-xs">{z.categoria ?? '—'}</td>
              <td className="text-muted text-xs">{z.fonte ?? '—'}</td>
              <td>
                {z.id && (
                  <Button variant="ghost" onClick={() => removeFrz.mutate(z.id as string)}>
                    remover
                  </Button>
                )}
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

// ---------------------------------------------------------------- DECEA sync

function DeceaSection() {
  const { data: status } = useDeceaStatus()
  const { data: notams = [] } = useNotams()
  const syncDecea = useSyncDecea()
  const [msg, setMsg] = useState<string | null>(null)

  async function sync() {
    setMsg(null)
    await syncDecea.mutateAsync()
    setMsg('Sincronização solicitada; atualize em instantes.')
    // A sincronização é assíncrona no servidor — refaz o status após alguns
    // segundos para refletir os novos contadores.
    setTimeout(() => {
      syncDecea.reset()
    }, 3000)
  }

  return (
    <section className="mb-8">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 className="mt-0 mb-0 font-bold text-base">
          Sincronização DECEA (AISWEB / NOTAM / SARPAS)
        </h3>
        <Button size="sm" disabled={syncDecea.isPending} onClick={sync}>
          {syncDecea.isPending ? 'Solicitando…' : 'Sincronizar agora'}
        </Button>
      </div>
      <p className="mt-0 mb-3 text-muted">
        FRZ permanentes vêm do GeoServer do AISWEB; NOTAMs são restrições
        temporárias; sem credenciais configuradas, usa-se um snapshot de
        demonstração.
      </p>

      {msg && (
        <div className="mb-3 text-sm" style={{ color: 'var(--color-accent)' }}>
          {msg}
        </div>
      )}

      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <div className="text-muted text-xs">FRZ (total)</div>
          <div className="font-bold text-2xl">{status?.frz_total ?? '—'}</div>
        </Card>
        <Card>
          <div className="text-muted text-xs">FRZ temporárias</div>
          <div className="font-bold text-2xl">{status?.frz_temporarias ?? '—'}</div>
        </Card>
        <Card>
          <div className="text-muted text-xs">NOTAMs ativos</div>
          <div className="font-bold text-2xl">{status?.notam_ativos ?? '—'}</div>
        </Card>
      </div>

      <h4 className="mt-0 mb-2 font-semibold text-sm">Últimas sincronizações</h4>
      <Table>
        <thead>
          <tr>
            <th>Tipo</th>
            <th>Fonte</th>
            <th>Itens</th>
            <th>Status</th>
            <th>Quando</th>
          </tr>
        </thead>
        <tbody>
          {(status?.ultimas_syncs ?? []).length === 0 && (
            <tr>
              <td colSpan={5} className="text-muted">
                Nenhuma sincronização registrada.
              </td>
            </tr>
          )}
          {(status?.ultimas_syncs ?? []).map((s, i) => (
            <tr key={`${s.tipo}-${s.ts}-${i}`}>
              <td className="text-xs">{s.tipo}</td>
              <td className="text-xs">{s.fonte}</td>
              <td className="text-xs">{s.itens}</td>
              <td>
                <Badge variant={s.status === 'ok' ? 'autorizado' : 'desconhecido'}>
                  {s.status}
                </Badge>
                {s.detalhe ? (
                  <span className="ml-1 text-muted text-xs">{s.detalhe}</span>
                ) : null}
              </td>
              <td className="text-xs">{fmtData(s.ts)}</td>
            </tr>
          ))}
        </tbody>
      </Table>

      <h4 className="mt-4 mb-2 font-semibold text-sm">NOTAMs ativos</h4>
      <Table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Janela</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {notams.length === 0 && (
            <tr>
              <td colSpan={3} className="text-muted">
                Nenhum NOTAM.
              </td>
            </tr>
          )}
          {notams.map((n) => (
            <tr key={n.notam_id}>
              <td>{n.nome}</td>
              <td className="text-xs">
                {fmtData(n.inicio)} → {fmtData(n.fim)}
              </td>
              <td>
                <Badge variant={n.ativo ? 'autorizado' : 'neutro'}>
                  {n.ativo ? 'ativo' : 'expirado'}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  )
}

// ------------------------------------------------- Destinatários de alerta

const NOTIF_FORM_INICIAL: { canal: NotifCanal; destino: string; nome: string } = {
  canal: 'whatsapp',
  destino: '',
  nome: '',
}

function NotifTargetsSection() {
  const { data: targets = [] } = useNotifTargets()
  const addTarget = useAddNotifTarget()
  const setActive = useSetNotifTargetActive()
  const removeTarget = useRemoveNotifTarget()
  const testAlert = useTestAlert()
  const [form, setForm] = useState(NOTIF_FORM_INICIAL)
  const [testMsg, setTestMsg] = useState<string | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!form.destino.trim()) return
    await addTarget.mutateAsync({
      canal: form.canal,
      destino: form.destino.trim(),
      ...(form.nome.trim() ? { nome: form.nome.trim() } : {}),
    })
    setForm(NOTIF_FORM_INICIAL)
  }

  async function test() {
    setTestMsg(null)
    const res = await testAlert.mutateAsync()
    if (res.alvos_ativos === 0) {
      setTestMsg('Nenhum destinatário ativo — adicione e ative pelo menos um.')
    } else {
      setTestMsg(`Teste enviado para ${res.alvos_ativos} destinatário(s) ativos.`)
    }
  }

  return (
    <section className="mb-8">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 className="mt-0 mb-0 font-bold text-base">
          Destinatários de alerta (WhatsApp / e-mail)
        </h3>
        <Button size="sm" disabled={testAlert.isPending} onClick={test}>
          {testAlert.isPending ? 'Enviando…' : 'Enviar alerta de teste'}
        </Button>
      </div>
      <p className="mt-0 mb-3 text-muted">
        As credenciais do provedor (WhatsApp Cloud API / SMTP) são configuradas no
        servidor (.env). Sem elas, os envios aparecem como “simulado”.
      </p>

      {testMsg && (
        <div className="mb-3 text-sm" style={{ color: 'var(--color-accent)' }}>
          {testMsg}
        </div>
      )}

      <Card className="mb-3">
        <form className="flex flex-wrap items-end gap-3" onSubmit={add}>
          <div className="min-w-[150px] flex-1">
            <Select
              label="Canal"
              value={form.canal}
              onChange={(e) =>
                setForm((f) => ({ ...f, canal: e.target.value as NotifCanal }))
              }
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="email">E-mail</option>
            </Select>
          </div>
          <div className="min-w-[200px] flex-2">
            <Input
              label="Destino"
              value={form.destino}
              onChange={(e) => setForm((f) => ({ ...f, destino: e.target.value }))}
              placeholder={
                form.canal === 'whatsapp' ? '+55DDDNÚMERO' : 'email@...'
              }
            />
          </div>
          <div className="min-w-[160px] flex-1">
            <Input
              label="Nome (opcional)"
              value={form.nome}
              onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
              placeholder="ex.: Plantão"
            />
          </div>
          <div className="max-w-[130px] min-w-[100px] flex-1">
            <Button type="submit" fullWidth disabled={addTarget.isPending}>
              Adicionar
            </Button>
          </div>
        </form>
      </Card>

      <Table>
        <thead>
          <tr>
            <th>Canal</th>
            <th>Destino</th>
            <th>Nome</th>
            <th>Ativo</th>
            {/* biome-ignore lint/a11y: coluna de ações sem título */}
            <th />
          </tr>
        </thead>
        <tbody>
          {targets.length === 0 && (
            <tr>
              <td colSpan={5} className="text-muted">
                Nenhum destinatário cadastrado.
              </td>
            </tr>
          )}
          {targets.map((t) => (
            <tr key={t.id}>
              <td>
                <Badge variant="neutro">
                  {t.canal === 'whatsapp' ? 'WhatsApp' : 'E-mail'}
                </Badge>
              </td>
              <td className="font-mono text-xs">{t.destino}</td>
              <td>{t.nome ?? '—'}</td>
              <td>
                <input
                  type="checkbox"
                  className="w-auto accent-(--color-accent)"
                  checked={t.ativo}
                  disabled={setActive.isPending}
                  onChange={(e) =>
                    setActive.mutate({ id: t.id, ativo: e.target.checked })
                  }
                />
              </td>
              <td>
                <Button variant="ghost" onClick={() => removeTarget.mutate(t.id)}>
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
      {isAdmin && <FrzSection />}
      {isAdmin && <DeceaSection />}
      {isAdmin && <NotifTargetsSection />}
    </div>
  )
}
