import * as XLSX from 'xlsx';

/**
 * Spreadsheet export helpers (native Excel .xlsx + UTF-8 BOM CSV).
 * Native .xlsx ensures Windows/browsers show the Microsoft Excel icon and preserve column widths & types.
 */

export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = Array.isArray(value) ? value.filter(Boolean).join('; ') : String(value);
  str = str.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  // Neutralize Excel formula injection while keeping valid signed numbers untouched
  if (/^[=+\-@\t]/.test(str) && !/^-?\d+(\.\d+)?$/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildExcelCsv(headers, rows) {
  const headerLine = headers.map(sanitizeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(sanitizeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export function downloadCsvString(csvText, filename = 'export.csv') {
  const normalized = String(csvText || '').replace(/\r?\n/g, '\r\n');
  const contentWithBom = normalized.startsWith('\uFEFF') ? normalized : `\uFEFF${normalized}`;
  const blob = new Blob([contentWithBom], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function downloadExcelWorkbook({ sheetName = 'Sheet1', headers = [], rows = [], filename = 'export.xlsx' }) {
  const normalizedRows = rows.map((row) =>
    row.map((cell) => {
      if (cell === null || cell === undefined) return '';
      if (typeof cell === 'number') return Number.isFinite(cell) ? cell : '';
      return Array.isArray(cell) ? cell.filter(Boolean).join('; ') : String(cell);
    })
  );

  const aoa = [headers, ...normalizedRows];
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  // Auto-fit column widths so Excel doesn't clip dates or currency columns
  worksheet['!cols'] = headers.map((header, colIdx) => {
    const headerLen = String(header || '').length;
    let maxLen = headerLen;
    for (const row of normalizedRows) {
      const len = String(row[colIdx] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(44, Math.max(10, maxLen + 3)) };
  });

  const workbook = XLSX.utils.book_new();
  const safeSheet = String(sheetName || 'Data').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Data';
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheet);

  const outName = filename.endsWith('.xlsx') ? filename : `${filename.replace(/\.csv$/i, '')}.xlsx`;
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  triggerBlobDownload(blob, outName);
}

export async function downloadExcelCsvBlob(blobOrData, filename = 'export.csv') {
  let rawText = '';
  if (blobOrData instanceof Blob) {
    rawText = await blobOrData.text();
  } else if (typeof blobOrData === 'string') {
    rawText = blobOrData;
  } else if (blobOrData && typeof blobOrData === 'object') {
    if (blobOrData.success === false || blobOrData.error) {
      throw new Error(blobOrData.message || 'CSV export failed on server');
    }
    rawText = String(blobOrData.data || '');
  }

  const trimmed = rawText.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed?.success === false || parsed?.error) {
        throw new Error(parsed.message || 'Server returned an error instead of CSV');
      }
    } catch (e) {
      if (e?.message && e.message !== 'Unexpected token') throw e;
    }
  }

  downloadCsvString(rawText, filename);
}

function triggerBlobDownload(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    window.URL.revokeObjectURL(url);
  }, 1000);
}
