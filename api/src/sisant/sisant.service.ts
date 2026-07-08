import * as fs from 'node:fs';
import * as path from 'node:path';

import { BadRequestException, Injectable } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { PrismaService } from '../prisma/prisma.service';

export interface SisantRegistro {
  codigo_aeronave: string | null;
  numero_serie: string | null;
  operador: string | null;
  cpf_cnpj_masc: string | null;
  fabricante: string | null;
  modelo: string | null;
  tipo_uso: string | null;
  ramo_atividade: string | null;
  validade: Date | null;
}

// Colunas esperadas no CSV do dado aberto ANAC (cabeçalho em português).
const COLUMNS = [
  'codigo_aeronave',
  'numero_serie',
  'operador',
  'cpf_cnpj_masc',
  'fabricante',
  'modelo',
  'tipo_uso',
  'ramo_atividade',
  'validade',
] as const;

const SAMPLE_PATH = path.join(process.cwd(), 'scripts', 'sisant-sample.csv');

@Injectable()
export class SisantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  // Busca por numero_serie OU codigo_aeronave (case-insensitive); retorna o 1º.
  async lookup(serial: string): Promise<SisantRegistro | null> {
    if (!serial) return null;
    const rows = await this.prisma.$queryRaw<SisantRegistro[]>`
      SELECT codigo_aeronave, numero_serie, operador, cpf_cnpj_masc, fabricante,
             modelo, tipo_uso, ramo_atividade, validade
      FROM sisant_registros
      WHERE lower(numero_serie) = lower(${serial})
         OR lower(codigo_aeronave) = lower(${serial})
      LIMIT 1`;
    return rows[0] ?? null;
  }

  async lookupResponse(serial: string) {
    return { registro: await this.lookup(serial) };
  }

  // Importa do csv_url (se fornecido) ou do arquivo local scripts/sisant-sample.csv.
  // UPSERT por codigo_aeronave — evita duplicar o seed.
  async import(user: JwtPayload, csvUrl?: string) {
    let raw: string;
    if (csvUrl) {
      const res = await fetch(csvUrl);
      if (!res.ok) {
        throw new BadRequestException(`falha ao baixar CSV (${res.status})`);
      }
      raw = await res.text();
    } else {
      if (!fs.existsSync(SAMPLE_PATH)) {
        throw new BadRequestException('arquivo de amostra não encontrado');
      }
      raw = fs.readFileSync(SAMPLE_PATH, 'utf-8');
    }

    const records = this.parseCsv(raw);
    let importados = 0;
    for (const rec of records) {
      const codigo = rec.codigo_aeronave || null;
      const validade = rec.validade ? new Date(rec.validade) : null;

      // A tabela não tem UNIQUE em codigo_aeronave (só índice), então fazemos
      // UPSERT verificando existência por codigo_aeronave — evita duplicar o seed.
      const existing = codigo
        ? await this.prisma.$queryRaw<{ id: string }[]>`
            SELECT id FROM sisant_registros WHERE codigo_aeronave = ${codigo} LIMIT 1`
        : [];

      if (existing.length > 0) {
        await this.prisma.$executeRaw`
          UPDATE sisant_registros SET
            numero_serie   = ${rec.numero_serie || null},
            operador       = ${rec.operador || null},
            cpf_cnpj_masc  = ${rec.cpf_cnpj_masc || null},
            fabricante     = ${rec.fabricante || null},
            modelo         = ${rec.modelo || null},
            tipo_uso       = ${rec.tipo_uso || null},
            ramo_atividade = ${rec.ramo_atividade || null},
            validade       = ${validade}::date,
            importado_em   = now()
          WHERE id = ${existing[0].id}::uuid`;
      } else {
        await this.prisma.$executeRaw`
          INSERT INTO sisant_registros
            (codigo_aeronave, numero_serie, operador, cpf_cnpj_masc, fabricante,
             modelo, tipo_uso, ramo_atividade, validade, importado_em)
          VALUES
            (${codigo}, ${rec.numero_serie || null}, ${rec.operador || null},
             ${rec.cpf_cnpj_masc || null}, ${rec.fabricante || null}, ${rec.modelo || null},
             ${rec.tipo_uso || null}, ${rec.ramo_atividade || null}, ${validade}::date, now())`;
      }
      importados += 1;
    }

    await this.audit.log(user, 'sisant_importado', csvUrl ?? 'sample', {
      total: records.length,
      importados,
      fonte: csvUrl ?? 'scripts/sisant-sample.csv',
    });
    return { importados, total: records.length };
  }

  // Parser CSV simples: split por linha/vírgula (o dado aberto ANAC não usa
  // vírgula dentro dos campos deste subconjunto). Aspas são removidas.
  private parseCsv(raw: string): Record<string, string>[] {
    const lines = raw
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.length > 0);
    if (lines.length < 2) return [];

    const header = lines[0].split(',').map(h => h.trim().toLowerCase());
    const out: Record<string, string>[] = [];
    for (const line of lines.slice(1)) {
      const cols = line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
      const rec: Record<string, string> = {};
      header.forEach((h, i) => {
        if ((COLUMNS as readonly string[]).includes(h)) rec[h] = cols[i] ?? '';
      });
      out.push(rec);
    }
    return out;
  }
}
