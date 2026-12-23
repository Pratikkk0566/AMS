/**
 * AMS Data Export Utilities
 *
 * Provides hardened CSV generation and browser download utilities with:
 * - Anti-formula injection sanitization (=, +, -, @, \t, \r)
 * - UTF-8 BOM (\uFEFF) for native Excel multilingual compatibility
 * - Strict omission of security fields (passwords, hashes, tokens, biometrics)
 * - Safe delimiter and quotation escaping
 */

/**
 * Characters that spreadsheet software (Excel, LibreOffice Calc, Google Sheets)
 * may interpret as the start of an executable formula.
 */
const FORMULA_TRIGGERS = ["=", "+", "-", "@", "\t", "\r"];

/**
 * Sensitive field names that MUST never be included in client-side data exports.
 */
export const FORBIDDEN_EXPORT_KEYS = new Set([
  "password",
  "temporaryPassword",
  "passwordHash",
  "biometricTemplate",
  "biometrics",
  "embedding",
  "embeddings",
  "vector",
  "token",
  "jwt",
  "authToken",
  "refreshToken",
  "secret",
]);

/**
 * Sanitizes a cell value to prevent CSV / Excel Formula Injection (CWE-1236).
 * Prepends a single quote (') if the value starts with an active formula character.
 *
 * @param {any} value - Cell value
 * @returns {string} Sanitized string representation
 */
export function sanitizeForFormulaInjection(value) {
  if (value === null || value === undefined) {
    return "";
  }

  const rawStr = String(value);
  if (rawStr.length === 0) {
    return "";
  }

  // Check if original string starts with a formula trigger (including \t or \r)
  const firstRawChar = rawStr.charAt(0);
  if (FORMULA_TRIGGERS.includes(firstRawChar)) {
    return "'" + rawStr;
  }

  const trimmed = rawStr.trim();
  if (trimmed.length === 0) {
    return "";
  }

  const firstTrimmedChar = trimmed.charAt(0);
  if (FORMULA_TRIGGERS.includes(firstTrimmedChar)) {
    return "'" + trimmed;
  }

  return trimmed;
}

/**
 * Formats a single CSV cell with RFC 4180 quotation and formula sanitization.
 *
 * @param {any} value - Raw cell value
 * @returns {string} Escaped and quoted CSV cell string
 */
export function formatCsvCell(value) {
  const sanitized = sanitizeForFormulaInjection(value);

  // If cell contains commas, quotes, or newlines, quote the cell and double internal quotes
  if (/[",\r\n]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }

  return sanitized;
}

/**
 * Generates an RFC 4180 CSV string with UTF-8 BOM.
 *
 * @param {Array<{ label: string, key?: string, format?: (val: any, row: any) => any }>} columns
 * @param {Array<object>} rows
 * @returns {string} Complete CSV string with BOM
 */
export function buildCsvContent(columns, rows) {
  if (!Array.isArray(columns) || columns.length === 0) {
    throw new Error("Columns definition array is required for export.");
  }

  // Filter out any column attempting to map to a forbidden key
  const safeColumns = columns.filter((col) => {
    if (col.key && FORBIDDEN_EXPORT_KEYS.has(col.key)) {
      console.warn(`[AMS Export] Blocked forbidden key from export: ${col.key}`);
      return false;
    }
    return true;
  });

  // 1. Header Row
  const headerRow = safeColumns.map((col) => formatCsvCell(col.label)).join(",");

  // 2. Data Rows
  const dataRows = (rows || []).map((row) => {
    return safeColumns
      .map((col) => {
        let rawVal = "";
        if (typeof col.format === "function") {
          rawVal = col.format(row[col.key], row);
        } else if (col.key) {
          rawVal = row[col.key];
        }
        return formatCsvCell(rawVal);
      })
      .join(",");
  });

  // UTF-8 Byte Order Mark (\uFEFF) ensures Excel opens multilingual text cleanly
  const bom = "\uFEFF";
  return bom + [headerRow, ...dataRows].join("\r\n");
}

/**
 * Returns today's date formatted as YYYY-MM-DD for standard filenames.
 *
 * @param {Date} [date=new Date()]
 * @returns {string} YYYY-MM-DD
 */
export function formatDateForFilename(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Cleans a filename component by replacing whitespace and special characters.
 *
 * @param {string} str
 * @returns {string} Safe filename segment
 */
export function sanitizeFilenamePart(str) {
  if (!str) return "export";
  return String(str)
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, "_")
    .replace(/_+/g, "_");
}

/**
 * Triggers a client-side file download using a temporary Blob URL.
 *
 * @param {string} content - Text file content
 * @param {string} filename - Downloaded filename
 * @param {string} [mimeType="text/csv;charset=utf-8;"] - File MIME type
 */
export function triggerFileDownload(content, filename, mimeType = "text/csv;charset=utf-8;") {
  if (typeof window === "undefined" || !window.document) {
    throw new Error("triggerFileDownload can only run in a browser environment.");
  }

  const blob = new Blob([content], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";

  window.document.body.appendChild(anchor);
  anchor.click();

  // Cleanup after trigger
  setTimeout(() => {
    window.document.body.removeChild(anchor);
    window.URL.revokeObjectURL(url);
  }, 150);
}

/**
 * High-level export helper for table datasets.
 *
 * @param {object} options
 * @param {string} options.filename - Output filename (e.g. "AMS_Companies_2026-11-22.csv")
 * @param {Array<{ label: string, key?: string, format?: (val: any, row: any) => any }>} options.columns
 * @param {Array<object>} options.data - Data rows
 * @returns {boolean} Success indicator
 */
export function exportTableToCsv({ filename, columns, data }) {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("No data records available to export.");
  }

  const csvContent = buildCsvContent(columns, data);
  triggerFileDownload(csvContent, filename);
  return true;
}
