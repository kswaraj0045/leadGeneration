import { Response, NextFunction } from 'express';
import ExcelJS from 'exceljs';
import { EnrichService } from '../services/enrichService.js';
import { ExportService } from '../services/exportService.js';
import { enrichListSchema } from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';

export class EnrichController {
  static async preview(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required for list enrichment.' });
        return;
      }

      const { csvContent, autoRevealTopContact } = enrichListSchema.parse(req.body);
      const result = await EnrichService.enrichCsvList({
        csvContent,
        autoRevealTopContact,
        userId: req.user.userId,
        organizationId: req.user.organizationId,
        userEmail: req.user.email,
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async exportEnriched(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }

      const format = ((req.query.format as string) || 'CSV').toUpperCase();
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rows.length === 0) {
        res.status(400).json({ success: false, message: 'No enriched rows provided for export.' });
        return;
      }

      if (format === 'EXCEL') {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Enriched_Accounts');
        sheet.columns = [
          { header: 'Input Name', key: 'inputName', width: 22 },
          { header: 'Input Domain', key: 'inputDomain', width: 20 },
          { header: 'Match Status', key: 'matchMethod', width: 14 },
          { header: 'Matched Company', key: 'companyName', width: 28 },
          { header: 'Category', key: 'industryCategory', width: 24 },
          { header: 'Location', key: 'location', width: 22 },
          { header: 'Website', key: 'website', width: 24 },
          { header: 'Verification', key: 'verificationStatus', width: 14 },
          { header: 'Capabilities', key: 'capabilities', width: 32 },
          { header: 'Certifications', key: 'certifications', width: 22 },
          { header: 'Top Contact', key: 'topContactName', width: 22 },
          { header: 'Contact Email', key: 'topContactEmail', width: 28 },
        ];
        rows.forEach((r: any) => {
          sheet.addRow({
            inputName: ExportService.sanitizeCsvCell(r.inputName),
            inputDomain: ExportService.sanitizeCsvCell(r.inputDomain),
            matchMethod: r.matched ? `MATCHED_${r.matchMethod}` : 'UNMATCHED',
            companyName: ExportService.sanitizeCsvCell(r.companyName),
            industryCategory: ExportService.sanitizeCsvCell(r.industryCategory),
            location: ExportService.sanitizeCsvCell(r.location),
            website: ExportService.sanitizeCsvCell(r.website),
            verificationStatus: r.verificationStatus,
            capabilities: ExportService.sanitizeCsvCell(r.capabilities),
            certifications: ExportService.sanitizeCsvCell(r.certifications),
            topContactName: ExportService.sanitizeCsvCell(r.topContactName),
            topContactEmail: ExportService.sanitizeCsvCell(r.topContactEmail),
          });
        });
        const buf = Buffer.from(await workbook.xlsx.writeBuffer());
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="viaset_enriched_list.xlsx"');
        res.send(buf);
        return;
      }

      const csv = EnrichService.toSanitizedCsv(rows);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="viaset_enriched_list.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
}
