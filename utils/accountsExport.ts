export type ExportFormat = 'excel' | 'csv' | 'json' | 'pdf';

export interface ExportTableSpec {
  filenameBase: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  summaryRows?: (string | number)[][];
}

function neutralizeFormulaCell(val: string | number): string {
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function escapeHtml(val: string | number): string {
  return neutralizeFormulaCell(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(val: string | number): string {
  const s = neutralizeFormulaCell(val);
  return `"${s.replace(/"/g, '""')}"`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportAccountsData(spec: ExportTableSpec, format: ExportFormat) {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const safeBase = spec.filenameBase.replace(/[^a-zA-Z0-9_-]/g, '_');

  if (format === 'csv') {
    const lines = [
      spec.headers.map(escapeCsvCell).join(','),
      ...spec.rows.map((row) => row.map(escapeCsvCell).join(',')),
      ...(spec.summaryRows ? [[], ...spec.summaryRows].map((row) => row.map(escapeCsvCell).join(',')) : []),
    ];
    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `${safeBase}_${dateStamp}.csv`);
    return;
  }

  if (format === 'json') {
    const records = spec.rows.map((row) => {
      const obj: Record<string, string | number> = {};
      spec.headers.forEach((h, i) => {
        obj[h] = row[i] ?? '';
      });
      return obj;
    });
    const payload = {
      title: spec.title,
      exportedAt: new Date().toISOString(),
      count: records.length,
      records,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    triggerDownload(blob, `${safeBase}_${dateStamp}.json`);
    return;
  }

  if (format === 'excel') {
    const headerCells = spec.headers.map((h) => `<th style="background:#1e293b;color:#ffffff;font-weight:bold;padding:8px;border:1px solid #cbd5e1;">${escapeHtml(h)}</th>`).join('');
    const bodyRows = spec.rows
      .map(
        (row) =>
          `<tr>${row
            .map((cell) => `<td style="padding:6px 8px;border:1px solid #cbd5e1;vertical-align:top;">${escapeHtml(cell)}</td>`)
            .join('')}</tr>`,
      )
      .join('');
    const summaryHtml = (spec.summaryRows || [])
      .map(
        (row) =>
          `<tr style="background:#f1f5f9;font-weight:bold;">${row
            .map((cell) => `<td style="padding:6px 8px;border:1px solid #cbd5e1;">${escapeHtml(cell)}</td>`)
            .join('')}</tr>`,
      )
      .join('');

    const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8" /></head>
<body>
  <table>
    <tr><td colspan="${spec.headers.length}" style="font-size:16px;font-weight:bold;padding:8px;">${escapeHtml(spec.title)}</td></tr>
    ${spec.subtitle ? `<tr><td colspan="${spec.headers.length}" style="font-size:12px;color:#475569;padding:4px 8px;">${escapeHtml(spec.subtitle)}</td></tr>` : ''}
    <tr>${headerCells}</tr>
    ${bodyRows}
    ${summaryHtml}
  </table>
</body>
</html>`;
    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    triggerDownload(blob, `${safeBase}_${dateStamp}.xls`);
    return;
  }

  // Printable PDF view
  const win = window.open('', '_blank', 'width=1050,height=750');
  if (!win) {
    window.print();
    return;
  }
  const headerCells = spec.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyRows = spec.rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');
  const summaryHtml = (spec.summaryRows || [])
    .map((row) => `<tr class="summary">${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(spec.title)}</title>
  <style>
    body { font-family: Inter, Arial, sans-serif; color: #0f172a; padding: 24px; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    p { font-size: 12px; color: #475569; margin: 0 0 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #f1f5f9; text-align: left; padding: 8px; border: 1px solid #cbd5e1; font-weight: 700; }
    td { padding: 7px 8px; border: 1px solid #e2e8f0; vertical-align: top; }
    tr.summary td { background: #f8fafc; font-weight: 700; border-top: 2px solid #94a3b8; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(spec.title)}</h1>
  <p>${escapeHtml(spec.subtitle || `Exported on ${new Date().toLocaleString('en-IN')}`)}</p>
  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}${summaryHtml}</tbody>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
