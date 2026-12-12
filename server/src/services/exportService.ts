import Papa from 'papaparse';
import ExcelJS from 'exceljs';

export interface ExportableCompany {
  'Company Name': string;
  'Industry Category': string;
  'Company Type': string;
  'City': string;
  'State': string;
  'Country': string;
  'Website': string;
  'Contact Email': string;
  'Contact Phone': string;
  'Employee Count': string;
  'Year Established': number | string;
  'Verification Status': string;
  'Data Source': string;
  'Capabilities': string;
  'Certifications': string;
  'Products': string;
  'Pipeline Status'?: string;
  'Notes'?: string;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export class ExportService {
  static sanitizeCsvCell(value: unknown): string | number {
    if (typeof value === 'number') return value;
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (FORMULA_PREFIX_RE.test(str)) {
      return `'${str}`;
    }
    return str;
  }

  static formatCompanyForExport(company: any, savedInfo?: any): ExportableCompany {
    const caps = (company.capabilities || []).map((c: any) => c.name).join('; ');
    const certs = (company.certifications || []).map((c: any) => c.name).join('; ');
    const prods = (company.products || []).map((p: any) => p.name).join('; ');

    return {
      'Company Name': company.name,
      'Industry Category': company.category?.name || 'General',
      'Company Type': company.companyType,
      'City': company.hqCity,
      'State': company.hqState,
      'Country': company.hqCountry,
      'Website': company.website || 'N/A',
      'Contact Email': company.contactEmail || 'N/A',
      'Contact Phone': company.contactPhone || 'N/A',
      'Employee Count': company.employeeCountRange || 'N/A',
      'Year Established': company.yearEstablished || 'N/A',
      'Verification Status': company.verificationStatus,
      'Data Source': company.dataSource,
      'Capabilities': caps || 'None listed',
      'Certifications': certs || 'None listed',
      'Products': prods || 'None listed',
      'Pipeline Status': savedInfo?.status || undefined,
      'Notes': savedInfo?.notes || undefined,
    };
  }

  static toCSV(records: ExportableCompany[]): string {
    const sanitizedRecords = records.map((rec) => {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(rec)) {
        out[k] = v === undefined ? undefined : this.sanitizeCsvCell(v);
      }
      return out;
    });
    return Papa.unparse(sanitizedRecords);
  }

  static async toExcel(records: ExportableCompany[], sheetTitle = 'Companies'): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'VIASET Intelligence Platform';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(sheetTitle, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.columns = [
      { header: 'Company Name', key: 'Company Name', width: 28 },
      { header: 'Industry Category', key: 'Industry Category', width: 24 },
      { header: 'Company Type', key: 'Company Type', width: 16 },
      { header: 'City', key: 'City', width: 16 },
      { header: 'State', key: 'State', width: 16 },
      { header: 'Country', key: 'Country', width: 16 },
      { header: 'Verification Status', key: 'Verification Status', width: 18 },
      { header: 'Capabilities', key: 'Capabilities', width: 35 },
      { header: 'Certifications', key: 'Certifications', width: 24 },
      { header: 'Products', key: 'Products', width: 30 },
      { header: 'Website', key: 'Website', width: 25 },
      { header: 'Contact Email', key: 'Contact Email', width: 25 },
      { header: 'Pipeline Status', key: 'Pipeline Status', width: 16 },
      { header: 'Notes', key: 'Notes', width: 30 },
    ];

    // Style header row
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F766E' }, // Teal accent
    };

    records.forEach((rec) => {
      sheet.addRow(rec);
    });

    const uint8Array = await workbook.xlsx.writeBuffer();
    return Buffer.from(uint8Array);
  }

  static toContactsCSV(contacts: any[]): string {
    const clean = contacts.map((c) => ({
      'Full Name': this.sanitizeCsvCell(c.fullName),
      'Job Title': this.sanitizeCsvCell(c.jobTitle),
      Department: this.sanitizeCsvCell(c.department),
      Seniority: this.sanitizeCsvCell(c.seniority),
      Company: this.sanitizeCsvCell(c.company?.name || ''),
      'Work Email': this.sanitizeCsvCell(c.workEmail || ''),
      'Email Status': this.sanitizeCsvCell(c.emailStatus),
      'Direct Phone': this.sanitizeCsvCell(c.directPhone || ''),
      LinkedIn: this.sanitizeCsvCell(c.linkedinUrl || ''),
      'Revealed At': c.revealedAt ? new Date(c.revealedAt).toISOString() : '',
    }));
    return Papa.unparse(clean);
  }

  static async toContactsExcel(contacts: any[]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Revealed_Contacts', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.columns = [
      { header: 'Full Name', key: 'fullName', width: 22 },
      { header: 'Job Title', key: 'jobTitle', width: 28 },
      { header: 'Department', key: 'department', width: 18 },
      { header: 'Seniority', key: 'seniority', width: 14 },
      { header: 'Company', key: 'company', width: 28 },
      { header: 'Work Email', key: 'workEmail', width: 28 },
      { header: 'Email Status', key: 'emailStatus', width: 14 },
      { header: 'Direct Phone', key: 'directPhone', width: 20 },
      { header: 'LinkedIn', key: 'linkedinUrl', width: 32 },
    ];
    contacts.forEach((c) => {
      sheet.addRow({
        fullName: this.sanitizeCsvCell(c.fullName),
        jobTitle: this.sanitizeCsvCell(c.jobTitle),
        department: this.sanitizeCsvCell(c.department),
        seniority: this.sanitizeCsvCell(c.seniority),
        company: this.sanitizeCsvCell(c.company?.name || ''),
        workEmail: this.sanitizeCsvCell(c.workEmail || ''),
        emailStatus: this.sanitizeCsvCell(c.emailStatus),
        directPhone: this.sanitizeCsvCell(c.directPhone || ''),
        linkedinUrl: this.sanitizeCsvCell(c.linkedinUrl || ''),
      });
    });
    const uint8Array = await workbook.xlsx.writeBuffer();
    return Buffer.from(uint8Array);
  }
}
