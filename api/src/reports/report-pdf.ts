// Laudo-evidência (doc de negócios, seção 6.2): PDF com trajetória, horários,
// identificadores e alertas, com SHA-256 do arquivo gravado em tabela
// append-only — cadeia de custódia para anexar a BO/perícia.
import PDFDocument from 'pdfkit';

import { IncidentRow } from '../incidents/incidents.service';
import { SisantRegistro } from '../sisant/sisant.service';

export interface ReportPoint {
  ts: Date;
  lat: number;
  lon: number;
  alt_m: number | null;
  pilot_lat: number | null;
  pilot_lon: number | null;
}

export interface ReportAlert {
  canal: string;
  destino: string | null;
  enviado_em: Date;
  status_entrega: string;
}

interface BuildPdfInput {
  incident: IncidentRow;
  points: ReportPoint[];
  alerts: ReportAlert[];
  sisant?: SisantRegistro | null;
}

export function buildPdf({ incident, points, alerts, sisant }: BuildPdfInput): Promise<Buffer> {
  return new Promise(resolve => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    const fmt = (d: Date | string | null) =>
      d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—';
    const selo: Record<string, string> = {
      autorizado: 'AUTORIZADO',
      nao_autorizado: 'NÃO AUTORIZADO',
      desconhecido: 'DESCONHECIDO',
    };

    doc.fontSize(16).text('LAUDO DE DETECÇÃO DE AERONAVE NÃO TRIPULADA', { align: 'center' });
    doc
      .moveDown(0.3)
      .fontSize(9)
      .fillColor('#555')
      .text(
        'Documento gerado automaticamente pela plataforma de monitoramento de espaço aéreo. ' +
          'A integridade deste arquivo é verificável pelo hash SHA-256 registrado no sistema.',
        { align: 'center' }
      );
    doc.moveDown(1).fillColor('#000');

    doc.fontSize(11).text(`Incidente: ${incident.id}`);
    doc.text(`Site: ${incident.site_nome}`);
    doc.text(`Zona violada: ${incident.geofence_nome || '—'} (severidade ${incident.severidade_max})`);
    doc.text(`Início: ${fmt(incident.inicio)}   Fim: ${fmt(incident.fim)}`);
    doc.text(`Drone: ${incident.make_model || 'não identificado'}   Serial: ${incident.drone_serial || '—'}`);
    doc.text(`Status de autorização no momento da detecção: ${selo[incident.autorizado] || incident.autorizado}`);
    doc.text(`Pontos de trilha registrados: ${points.length}`);
    doc.moveDown(1);

    // esboço da trajetória (lat/lon normalizados numa caixa)
    if (points.length > 1) {
      doc.fontSize(12).text('Trajetória registrada', { underline: true }).moveDown(0.5);
      const x0 = 70,
        y0 = doc.y,
        w = 450,
        h = 240;
      const lats = points.map(p => p.lat),
        lons = points.map(p => p.lon);
      const minLat = Math.min(...lats),
        maxLat = Math.max(...lats);
      const minLon = Math.min(...lons),
        maxLon = Math.max(...lons);
      const sx = (lon: number) => x0 + ((lon - minLon) / (maxLon - minLon || 1)) * w;
      const sy = (lat: number) => y0 + h - ((lat - minLat) / (maxLat - minLat || 1)) * h;
      doc.rect(x0 - 10, y0 - 10, w + 20, h + 20).stroke('#999');
      doc.moveTo(sx(points[0].lon), sy(points[0].lat));
      for (const p of points.slice(1)) doc.lineTo(sx(p.lon), sy(p.lat));
      doc.stroke('#c0392b');
      const first = points[0],
        last = points[points.length - 1];
      doc.circle(sx(first.lon), sy(first.lat), 4).fill('#27ae60');
      doc.circle(sx(last.lon), sy(last.lat), 4).fill('#2c3e50');
      doc.fillColor('#000').fontSize(8);
      doc.text(
        `● entrada ${fmt(first.ts)} (${first.lat.toFixed(5)}, ${first.lon.toFixed(5)})`,
        x0 - 10,
        y0 + h + 16
      );
      doc.text(`● última posição ${fmt(last.ts)} (${last.lat.toFixed(5)}, ${last.lon.toFixed(5)})`);
      const pilot = points.findLast(p => p.pilot_lat != null);
      if (pilot) {
        doc.text(`Posição estimada do piloto: ${pilot.pilot_lat.toFixed(5)}, ${pilot.pilot_lon.toFixed(5)}`);
      }
      doc.moveDown(1);
    }

    doc.fontSize(12).text('Alertas emitidos', { underline: true }).moveDown(0.5).fontSize(9);
    if (alerts.length === 0) doc.text('Nenhum alerta registrado.');
    for (const a of alerts) {
      doc.text(`${fmt(a.enviado_em)} — ${a.canal} → ${a.destino || '—'} [${a.status_entrega}]`);
    }

    // Registro SISANT (dado aberto ANAC): cruza o serial detectado com o cadastro.
    doc
      .moveDown(1)
      .fontSize(12)
      .fillColor('#000')
      .text('Registro SISANT (dados abertos ANAC)', { underline: true })
      .moveDown(0.5)
      .fontSize(9);
    if (sisant) {
      const validade = sisant.validade
        ? new Date(sisant.validade).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
        : '—';
      doc.text(`Operador: ${sisant.operador || '—'}`);
      doc.text(`Modelo: ${sisant.modelo || '—'}`);
      doc.text(`Tipo de uso: ${sisant.tipo_uso || '—'}`);
      doc.text(`Validade do cadastro: ${validade}`);
      doc.text(`Código ANAC: ${sisant.codigo_aeronave || '—'}`);
    } else {
      doc
        .fillColor('#c0392b')
        .text(
          'Serial não localizado no SISANT — possível operação não cadastrada ' +
            '(indício de irregularidade).'
        )
        .fillColor('#000');
    }

    doc
      .moveDown(2)
      .fontSize(8)
      .fillColor('#555')
      .text(
        'Sistema de detecção passiva (recepção de radiofrequência), sem qualquer interferência ' +
          'na aeronave. Dados tratados conforme LGPD; acesso registrado em trilha de auditoria.'
      );
    doc.end();
  });
}
