import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { readAsStringAsync } from 'expo-file-system/legacy';
import JSZip from 'jszip';
import { Platform } from 'react-native';

export interface DocxTableCell {
  lines: string[];
  colSpan: number;
}

export interface DocxTable {
  rows: DocxTableCell[][];
}

export interface PickedSyllabusFile {
  name: string;
  mimeType: string;
  uri: string;
  sizeBytes: number;
  base64Data: string;
  extractedText?: string;
  extractedTables?: DocxTable[];
}

export const SUPPORTED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];

function inferMimeType(name: string, provided?: string | null): string {
  if (
    provided &&
    provided.trim().length > 0 &&
    provided !== 'application/octet-stream'
  ) {
    return provided;
  }
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  return provided || 'application/octet-stream';
}

export function isSupportedDocument(name: string, mimeType?: string | null): boolean {
  const lower = name.toLowerCase();
  const mime = (mimeType ?? '').toLowerCase();
  return (
    lower.endsWith('.pdf') ||
    lower.endsWith('.docx') ||
    lower.endsWith('.doc') ||
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    mime.includes('pdf') ||
    mime.includes('wordprocessingml') ||
    mime.includes('msword') ||
    mime.includes('spreadsheetml') ||
    mime.includes('ms-excel')
  );
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function decodeXmlParagraphs(xml: string): string[] {
  const withBreaks = xml
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<w:tab[^>]*\/>/g, ' ')
    .replace(/<\/w:p>/g, '\n');
  const stripped = decodeEntities(withBreaks.replace(/<[^>]+>/g, ''));
  return stripped
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function parseDocxTables(docXml: string): DocxTable[] {
  const tables: DocxTable[] = [];
  const tableRegex = /<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/g;
  let tblMatch: RegExpExecArray | null;

  while ((tblMatch = tableRegex.exec(docXml)) !== null) {
    const tblBody = tblMatch[1];
    const rows: DocxTableCell[][] = [];
    const rowRegex = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
    let rowMatch: RegExpExecArray | null;

    while ((rowMatch = rowRegex.exec(tblBody)) !== null) {
      const rowBody = rowMatch[1];
      const cells: DocxTableCell[] = [];
      const cellRegex = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
      let cellMatch: RegExpExecArray | null;

      while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
        const cellXml = cellMatch[1];
        const spanMatch = cellXml.match(/<w:gridSpan\b[^>]*w:val="(\d+)"/);
        const colSpan = spanMatch ? Math.max(1, parseInt(spanMatch[1], 10)) : 1;
        const lines = decodeXmlParagraphs(cellXml);
        cells.push({ lines, colSpan });
      }

      if (cells.length > 0) {
        rows.push(cells);
      }
    }

    if (rows.length > 0) {
      tables.push({ rows });
    }
  }

  return tables;
}

function decodeXmlEntities(xml: string): string {
  return decodeEntities(
    xml
      .replace(/<w:p[^>]*>/g, '\n')
      .replace(/<w:tab[^>]*\/>/g, '\t')
      .replace(/<w:br[^>]*\/>/g, '\n')
      .replace(/<\/w:tr>/g, '\n')
      .replace(/<\/w:tc>/g, ' | ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractDocxContent(base64Data: string): Promise<{
  text: string;
  tables: DocxTable[];
}> {
  const zip = await JSZip.loadAsync(base64Data, { base64: true });
  const parts: string[] = [];
  let tables: DocxTable[] = [];

  const docXml = await zip.file('word/document.xml')?.async('string');
  if (docXml) {
    tables = parseDocxTables(docXml);
    parts.push(decodeXmlEntities(docXml));
  }

  for (const filename of Object.keys(zip.files)) {
    if (
      (filename.startsWith('word/header') || filename.startsWith('word/footer')) &&
      filename.endsWith('.xml')
    ) {
      const extra = await zip.file(filename)?.async('string');
      if (extra) {
        const cleaned = decodeXmlEntities(extra);
        if (cleaned) parts.push(cleaned);
      }
    }
  }

  return {
    text: parts.join('\n\n').trim(),
    tables,
  };
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = ref.match(/^([A-Z]+)(\d+)$/i);
  if (!m) return null;
  return {
    col: colLettersToIndex(m[1].toUpperCase()),
    row: parseInt(m[2], 10) - 1,
  };
}

async function extractXlsxContent(base64Data: string): Promise<{
  text: string;
  tables: DocxTable[];
}> {
  const zip = await JSZip.loadAsync(base64Data, { base64: true });

  // 1. Load shared strings table
  const sharedStrings: string[] = [];
  const ssXml = await zip.file('xl/sharedStrings.xml')?.async('string');
  if (ssXml) {
    const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let siMatch: RegExpExecArray | null;
    while ((siMatch = siRegex.exec(ssXml)) !== null) {
      const cleanedSi = siMatch[1].replace(/<rPh\b[^>]*>[\s\S]*?<\/rPh>/g, '');
      const tMatches = [...cleanedSi.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)];
      const combined = decodeEntities(tMatches.map((m) => m[1]).join(''));
      sharedStrings.push(combined);
    }
  }

  // 2. Parse worksheets in numeric order (sheet1, sheet2, ..., sheet10)
  const sheetPaths = Object.keys(zip.files)
    .filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(f))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)?.[0] ?? '0', 10);
      const nb = parseInt(b.match(/\d+/)?.[0] ?? '0', 10);
      return na - nb;
    });

  const tables: DocxTable[] = [];
  const textLines: string[] = [];

  for (const sheetPath of sheetPaths) {
    const xml = await zip.file(sheetPath)?.async('string');
    if (!xml) continue;

    // Parse merged cell ranges (e.g. <mergeCell ref="B3:D3"/>)
    const mergeColSpans = new Map<string, number>();
    const skippedMerged = new Set<string>();
    const verticalCarry = new Map<string, string>();
    const mergeRegex = /<mergeCell\b[^>]*ref="([A-Z]+\d+):([A-Z]+\d+)"/gi;
    let mergeMatch: RegExpExecArray | null;
    while ((mergeMatch = mergeRegex.exec(xml)) !== null) {
      const start = parseCellRef(mergeMatch[1]);
      const end = parseCellRef(mergeMatch[2]);
      if (!start || !end) continue;
      const span = Math.max(1, end.col - start.col + 1);
      mergeColSpans.set(`${start.row}:${start.col}`, span);
      for (let r = start.row; r <= end.row; r++) {
        for (let c = start.col; c <= end.col; c++) {
          if (r === start.row && c === start.col) continue;
          if (c > start.col) {
            skippedMerged.add(`${r}:${c}`);
          } else {
            // Vertical continuation in same column: preserve label (e.g. Monday spanning 2 rows)
            verticalCarry.set(`${r}:${c}`, `${start.row}:${start.col}`);
            if (span > 1) {
              mergeColSpans.set(`${r}:${c}`, span);
            }
          }
        }
      }
    }

    // Parse rows & cells into grid map
    const rowCellsMap = new Map<number, Map<number, string[]>>();
    let maxRow = 0;
    let maxCol = 0;

    const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = rowRegex.exec(xml)) !== null) {
      const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
        const attrs = cellMatch[1];
        const body = cellMatch[2];
        const refMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
        if (!refMatch) continue;
        const pos = parseCellRef(refMatch[1]);
        if (!pos) continue;

        const typeMatch = attrs.match(/\bt="([^"]+)"/i);
        const cellType = typeMatch ? typeMatch[1] : '';

        let rawVal = '';
        if (cellType === 'inlineStr' || body.includes('<is>')) {
          const tMatches = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)];
          rawVal = decodeEntities(tMatches.map((m) => m[1]).join(''));
        } else {
          const vMatch = body.match(/<v>([\s\S]*?)<\/v>/);
          if (vMatch) {
            if (cellType === 's') {
              const idx = parseInt(vMatch[1], 10);
              rawVal = sharedStrings[idx] ?? '';
            } else {
              rawVal = decodeEntities(vMatch[1]);
            }
          }
        }

        const lines = rawVal
          .split(/\r?\n/)
          .map((l) => l.replace(/\s+/g, ' ').trim())
          .filter(Boolean);

        if (!rowCellsMap.has(pos.row)) {
          rowCellsMap.set(pos.row, new Map());
        }
        rowCellsMap.get(pos.row)!.set(pos.col, lines);
        if (pos.row > maxRow) maxRow = pos.row;
        if (pos.col > maxCol) maxCol = pos.col;
      }
    }

    const tableRows: DocxTableCell[][] = [];
    for (let r = 0; r <= maxRow; r++) {
      const rowMap = rowCellsMap.get(r);
      if (!rowMap) continue;
      const cells: DocxTableCell[] = [];
      let rowHasText = false;

      for (let c = 0; c <= maxCol; c++) {
        if (skippedMerged.has(`${r}:${c}`)) continue;
        const colSpan = mergeColSpans.get(`${r}:${c}`) ?? 1;
        let lines = rowMap.get(c) ?? [];
        if (lines.length === 0 && verticalCarry.has(`${r}:${c}`)) {
          const originKey = verticalCarry.get(`${r}:${c}`)!;
          const [orow, ocol] = originKey.split(':').map(Number);
          lines = rowCellsMap.get(orow)?.get(ocol) ?? [];
        } else if (lines.length > 0) {
          rowHasText = true;
        }
        cells.push({ lines, colSpan });
      }

      if (rowHasText) {
        tableRows.push(cells);
        textLines.push(
          cells
            .map((cell) => cell.lines.join(' '))
            .filter(Boolean)
            .join(' | ')
        );
      }
    }

    if (tableRows.length > 0) {
      tables.push({ rows: tableRows });
    }
  }

  return {
    text: textLines.join('\n').trim(),
    tables,
  };
}

function extractLegacyAsciiText(base64Data: string): string {
  const binary = atob(base64Data);
  const matches = binary.match(/[A-Za-z0-9 ,.:;!?()\-/\n\r\t@'"&]{5,}/g);
  return matches ? matches.join('\n').slice(0, 30000) : '';
}

async function readUriWithFileReader(uri: string): Promise<string> {
  const response = await fetch(uri);
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Failed to encode selected document as base64.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Unable to read selected document.'));
    };
    reader.readAsDataURL(blob);
  });
}

async function readUriAsBase64(uri: string, preloadedBase64?: string): Promise<string> {
  if (preloadedBase64) return preloadedBase64;

  try {
    const file = new File(uri);
    return await file.base64();
  } catch {
    // Fallback for Expo Go scoped storage / content:// URIs
  }

  try {
    return await readAsStringAsync(uri, { encoding: 'base64' });
  } catch {
    // Fallback to Blob + FileReader via ContentResolver / fetch
  }

  return readUriWithFileReader(uri);
}

export async function readDocumentFromUri(params: {
  uri: string;
  name?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  base64?: string;
}): Promise<PickedSyllabusFile> {
  let rawName =
    params.name?.trim() ||
    decodeURIComponent(params.uri).split('/').pop() ||
    'timetable';
  let mimeType = inferMimeType(rawName, params.mimeType);
  const base64Data = await readUriAsBase64(params.uri, params.base64);

  let extractedText: string | undefined;
  let extractedTables: DocxTable[] | undefined;

  // Magic-byte detection fallback when Android content:// URIs omit file extension/MIME
  let head = '';
  try {
    const cleanHeadB64 = base64Data.replace(/\s+/g, '').slice(0, 16);
    const padded = cleanHeadB64.padEnd(Math.ceil(cleanHeadB64.length / 4) * 4, '=');
    head = atob(padded);
  } catch {
    head = '';
  }

  if (
    mimeType === 'application/octet-stream' ||
    mimeType === 'application/zip' ||
    !isSupportedDocument(rawName, mimeType)
  ) {
    if (head.startsWith('%PDF')) {
      mimeType = 'application/pdf';
      if (!rawName.toLowerCase().endsWith('.pdf')) rawName = `${rawName}.pdf`;
    } else if (head.startsWith('PK\x03\x04')) {
      try {
        const zip = await JSZip.loadAsync(base64Data, { base64: true });
        if (zip.file('word/document.xml')) {
          mimeType =
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
          if (!rawName.toLowerCase().endsWith('.docx')) rawName = `${rawName}.docx`;
        } else if (zip.file('xl/workbook.xml')) {
          mimeType =
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
          if (!rawName.toLowerCase().endsWith('.xlsx')) rawName = `${rawName}.xlsx`;
        }
      } catch {
        // Not a valid Office Open XML zip archive
      }
    }
  }

  const lowerName = rawName.toLowerCase();

  if (mimeType.includes('wordprocessingml') || lowerName.endsWith('.docx')) {
    const docx = await extractDocxContent(base64Data);
    extractedText = docx.text;
    extractedTables = docx.tables;
  } else if (
    mimeType.includes('spreadsheetml') ||
    lowerName.endsWith('.xlsx')
  ) {
    const xlsx = await extractXlsxContent(base64Data);
    extractedText = xlsx.text;
    extractedTables = xlsx.tables;
  } else if (
    mimeType === 'application/msword' ||
    mimeType === 'application/vnd.ms-excel' ||
    lowerName.endsWith('.doc') ||
    lowerName.endsWith('.xls')
  ) {
    extractedText = extractLegacyAsciiText(base64Data);
  }

  return {
    name: rawName,
    mimeType,
    uri: params.uri,
    sizeBytes: params.sizeBytes ?? Math.round((base64Data.length * 3) / 4),
    base64Data,
    extractedText,
    extractedTables,
  };
}

export async function pickAndReadDocument(): Promise<PickedSyllabusFile | null> {
  const isAndroidExpoGo =
    Platform.OS === 'android' && Constants.appOwnership === 'expo';

  const result = await DocumentPicker.getDocumentAsync({
    type: SUPPORTED_MIME_TYPES,
    copyToCacheDirectory: !isAndroidExpoGo,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  return readDocumentFromUri({
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType,
    sizeBytes: asset.size,
    base64: asset.base64,
  });
}
