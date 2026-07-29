import * as XLSX from 'xlsx';

export interface BulkUploadRow {
  towerName: string;
  unitId: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  tenantName?: string;
  tenantPhone?: string;
  numPeople?: number;
  hasPets?: boolean;
}

export interface ValidationResult {
  rows: BulkUploadRow[];
  errors: { row: number; field: string; message: string }[];
  warnings: { row: number; field: string; message: string }[];
  valid: boolean;
}

const REQUIRED_FIELDS = ['towerName', 'unitId', 'ownerName', 'ownerPhone'];

const fieldLabels: Record<string, string> = {
  towerName: 'Número de Torre',
  unitId: 'Número de Apartamento',
  ownerName: 'Nombre Propietario',
  ownerPhone: 'Teléfono Propietario',
  ownerEmail: 'Correo Propietario',
  tenantName: 'Nombre Arrendatario',
  tenantPhone: 'Teléfono Arrendatario',
  numPeople: 'Número de Personas',
  hasPets: 'Mascotas',
};

export function generateTemplate(): Blob {
  const headers = [
    'Número de Torre',
    'Número de Apartamento',
    'Nombre Propietario',
    'Teléfono Propietario',
    'Correo Propietario',
    'Nombre Arrendatario (Opcional)',
    'Teléfono Arrendatario (Opcional)',
    'Número de Personas',
    'Mascotas (Sí/No)',
  ];

  const example = [
    ['Torre 1', '101', 'Carlos Andrés Gómez', '+57 310 456 7890', 'carlos@example.co', '', '', '3', 'Sí'],
    ['Torre 1', '102', 'Liliana María Torres', '+57 311 234 5670', 'liliana@example.co', 'Sebastián Martínez', '+57 320 111 2222', '2', 'No'],
  ];

  const ws = XLSX.utils.aoa_to_sheet([headers, ...example]);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 2, 18) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Directorio');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function downloadTemplate() {
  const blob = generateTemplate();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Livo_Plantilla_Directorio.xlsx';
  a.click();
  URL.revokeObjectURL(url);
}

function normalizeHeader(h: string): string {
  const lower = h.toLowerCase().trim();
  if (lower.includes('torre')) return 'towerName';
  if (lower.includes('apartamento') || lower.includes('apto') || lower.includes('inmueble')) return 'unitId';
  if (lower.includes('propietario') && lower.includes('nombre')) return 'ownerName';
  if (lower.includes('propietario') && (lower.includes('tel') || lower.includes('cel'))) return 'ownerPhone';
  if (lower.includes('propietario') && lower.includes('correo')) return 'ownerEmail';
  if (lower.includes('arrendatario') && lower.includes('nombre')) return 'tenantName';
  if (lower.includes('arrendatario') && (lower.includes('tel') || lower.includes('cel'))) return 'tenantPhone';
  if (lower.includes('personas')) return 'numPeople';
  if (lower.includes('mascota')) return 'hasPets';
  return '';
}

function parseHasPets(val: string): boolean {
  const v = val.toLowerCase().trim();
  return v === 'si' || v === 'sí' || v === 's' || v === 'yes' || v === 'y' || v === 'true';
}

const phoneRegex = /^\+?[\d\s\-()]{7,}$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseAndValidate(file: File): Promise<ValidationResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, string>>(ws, { defval: '' });

        const rows: BulkUploadRow[] = [];
        const errors: ValidationResult['errors'] = [];
        const warnings: ValidationResult['warnings'] = [];

        rawRows.forEach((raw, idx) => {
          const rowNum = idx + 2; // +1 for header, +1 for 1-based
          const mapped: Record<string, string> = {};
          for (const [key, val] of Object.entries(raw)) {
            const field = normalizeHeader(key);
            if (field) mapped[field] = String(val).trim();
          }

          const row: BulkUploadRow = {
            towerName: mapped.towerName || '',
            unitId: mapped.unitId || '',
            ownerName: mapped.ownerName || '',
            ownerPhone: mapped.ownerPhone || '',
            ownerEmail: mapped.ownerEmail || '',
            tenantName: mapped.tenantName || undefined,
            tenantPhone: mapped.tenantPhone || undefined,
            numPeople: mapped.numPeople ? Number(mapped.numPeople) : undefined,
            hasPets: mapped.hasPets ? parseHasPets(mapped.hasPets) : undefined,
          };

          // Validate required fields
          for (const field of REQUIRED_FIELDS) {
            if (!row[field as keyof BulkUploadRow]) {
              errors.push({ row: rowNum, field, message: `${fieldLabels[field]} es obligatorio` });
            }
          }

          // Validate phone format
          if (row.ownerPhone && !phoneRegex.test(row.ownerPhone)) {
            errors.push({ row: rowNum, field: 'ownerPhone', message: 'Teléfono de propietario inválido' });
          }
          if (row.tenantPhone && !phoneRegex.test(row.tenantPhone)) {
            warnings.push({ row: rowNum, field: 'tenantPhone', message: 'Teléfono de arrendatario inválido' });
          }

          // Validate email format
          if (row.ownerEmail && !emailRegex.test(row.ownerEmail)) {
            errors.push({ row: rowNum, field: 'ownerEmail', message: 'Correo de propietario inválido' });
          }

          rows.push(row);
        });

        resolve({
          rows,
          errors,
          warnings,
          valid: errors.length === 0 && rows.length > 0,
        });
      } catch {
        reject(new Error('No se pudo leer el archivo. Verifica que sea un .xlsx o .csv válido.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo'));
    reader.readAsArrayBuffer(file);
  });
}
