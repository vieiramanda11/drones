// Tokens de cor do domínio (selo de autorização e severidade de zona).
// Os tokens visuais gerais vivem em src/app/globals.css (@theme).
import type { Seal, Severidade } from '@/types/api'

export const SEAL_COLOR: Record<Seal, string> = {
  autorizado: '#34d399',
  nao_autorizado: '#f43f5e',
  desconhecido: '#fbbf24',
}

export const SEAL_LABEL: Record<Seal, string> = {
  autorizado: 'Autorizado',
  nao_autorizado: 'NÃO autorizado',
  desconhecido: 'Desconhecido',
}

export const SEV_COLOR: Record<Severidade, string> = {
  baixa: '#64748b',
  media: '#fbbf24',
  alta: '#fb923c',
  critica: '#f43f5e',
}

export const FRZ_COLOR = '#a855f7'
