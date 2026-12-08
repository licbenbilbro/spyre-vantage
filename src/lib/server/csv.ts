/**
 * CSV for the admin export (IF-14). Quotes every field and defuses spreadsheet formulas:
 * a cell a member typed that starts with = + - @ (or a tab or carriage return) gets a leading
 * apostrophe, so Excel and Sheets show it as text instead of running it.
 */
export function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  // BOM so Excel opens UTF-8 (en dashes in the amount bands) correctly; CRLF per RFC 4180.
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
