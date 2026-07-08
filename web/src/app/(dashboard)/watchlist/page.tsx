'use client'

// Whitelist/blacklist com autor, nota e auditoria (doc de negócios, seção 6.2).
import { Badge, Button, Card, Input, Select, Table } from '@designSystem/index'
import { useAddWatchlist, useRemoveWatchlist, useWatchlist } from '@hooks/useWatchlist'
import { userAtom } from '@store/auth'
import { useAtomValue } from 'jotai'
import { type FormEvent, useState } from 'react'

export default function WatchlistPage() {
  const user = useAtomValue(userAtom)
  const canEdit = user != null && ['admin', 'operador'].includes(user.papel)
  const { data: items = [] } = useWatchlist()
  const addWatchlist = useAddWatchlist()
  const removeWatchlist = useRemoveWatchlist()
  const [form, setForm] = useState({
    tipo: 'white' as 'white' | 'black',
    drone_serial: '',
    nota: '',
  })

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!form.drone_serial) return
    await addWatchlist.mutateAsync(form)
    setForm({ tipo: 'white', drone_serial: '', nota: '' })
  }

  return (
    <div className="mx-auto h-full max-w-[1100px] overflow-auto p-5">
      <h2 className="mt-0 mb-3 font-bold text-xl">Watchlist</h2>
      <p className="mb-4 text-muted">
        <b>Whitelist</b>: drones da casa (inspeção, segurança) não alarmam em zonas que
        permitem. <b>Blacklist</b>: reincidentes recebem selo "não autorizado"
        imediatamente.
      </p>
      {canEdit && (
        <Card className="mb-4">
          <form className="flex flex-wrap items-end gap-3" onSubmit={add}>
            <div className="max-w-[140px] min-w-[120px] flex-1">
              <Select
                label="Tipo"
                value={form.tipo}
                onChange={(e) =>
                  setForm({ ...form, tipo: e.target.value as 'white' | 'black' })
                }
              >
                <option value="white">whitelist</option>
                <option value="black">blacklist</option>
              </Select>
            </div>
            <div className="min-w-[140px] flex-1">
              <Input
                label="Serial do drone"
                value={form.drone_serial}
                onChange={(e) => setForm({ ...form, drone_serial: e.target.value })}
                placeholder="ex.: DJI-1581F5..."
              />
            </div>
            <div className="min-w-[140px] flex-2">
              <Input
                label="Nota"
                value={form.nota}
                onChange={(e) => setForm({ ...form, nota: e.target.value })}
                placeholder="quem é / por quê"
              />
            </div>
            <div className="max-w-[120px] min-w-[100px] flex-1">
              <Button type="submit" fullWidth>
                Adicionar
              </Button>
            </div>
          </form>
        </Card>
      )}
      <Table>
        <thead>
          <tr>
            <th>Tipo</th>
            <th>Serial</th>
            <th>Nota</th>
            <th>Autor</th>
            <th>Desde</th>
            {/* biome-ignore lint/a11y: coluna de ações sem título */}
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((w) => (
            <tr key={w.id}>
              <td>
                <Badge variant={w.tipo === 'white' ? 'autorizado' : 'nao_autorizado'}>
                  {w.tipo}
                </Badge>
              </td>
              <td className="font-mono text-xs">{w.drone_serial}</td>
              <td>{w.nota}</td>
              <td>{w.autor}</td>
              <td>{new Date(w.criado_em).toLocaleDateString('pt-BR')}</td>
              <td>
                {canEdit && (
                  <Button variant="ghost" onClick={() => removeWatchlist.mutate(w.id)}>
                    remover
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  )
}
