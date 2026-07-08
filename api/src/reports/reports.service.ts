import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

import { Injectable, NotFoundException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/interfaces';
import { IncidentsService } from '../incidents/incidents.service';
import { PrismaService } from '../prisma/prisma.service';
import { SisantService } from '../sisant/sisant.service';
import { buildPdf, ReportPoint } from './report-pdf';

const REPORTS_DIR = process.env.REPORTS_DIR || '/data/reports';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly incidentsService: IncidentsService,
    private readonly audit: AuditService,
    private readonly sisant: SisantService
  ) {}

  async generate(user: JwtPayload, incidentId: string) {
    const incident = await this.incidentsService.ownIncident(user, incidentId);
    if (!incident) throw new NotFoundException('não encontrado');

    const points = await this.prisma.$queryRaw<ReportPoint[]>`
      SELECT ts, lat, lon, alt_m, pilot_lat, pilot_lon FROM track_points
      WHERE track_id = ${incident.track_id} ORDER BY ts LIMIT 20000`;
    const alerts = await this.prisma.alert.findMany({
      where: { incident_id: incidentId },
      select: { canal: true, destino: true, enviado_em: true, status_entrega: true },
      orderBy: { enviado_em: 'asc' },
    });

    // Dado aberto ANAC: sempre incluído no laudo (é dado público). Se o serial
    // não estiver cadastrado, o laudo aponta indício de irregularidade.
    const sisant = incident.drone_serial
      ? await this.sisant.lookup(incident.drone_serial)
      : null;

    const pdf = await buildPdf({ incident, points, alerts, sisant });
    const sha256 = crypto.createHash('sha256').update(pdf).digest('hex');

    fs.mkdirSync(REPORTS_DIR, { recursive: true });
    const report = await this.prisma.report.create({
      data: { incident_id: incidentId, gerado_por: user.sub, pdf_path: '', sha256 },
      select: { id: true, gerado_em: true },
    });
    const pdfPath = path.join(REPORTS_DIR, `laudo-${report.id}.pdf`);
    fs.writeFileSync(pdfPath, pdf);
    await this.prisma.report.update({ where: { id: report.id }, data: { pdf_path: pdfPath } });
    await this.audit.log(user, 'laudo_gerado', incidentId, { report_id: report.id, sha256 });

    return { report: { id: report.id, gerado_em: report.gerado_em, sha256 } };
  }

  async findForDownload(user: JwtPayload, reportId: string) {
    const rows = await this.prisma.$queryRaw<{ pdf_path: string; sha256: string }[]>`
      SELECT r.pdf_path, r.sha256 FROM reports r
      JOIN incidents i ON i.id = r.incident_id
      JOIN sites st ON st.id = i.site_id
      WHERE r.id = ${reportId} AND st.tenant_id = ${user.tenant_id}`;
    if (!rows[0]) throw new NotFoundException('não encontrado');
    await this.audit.log(user, 'laudo_baixado', reportId);
    return rows[0];
  }
}
