#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const catalogPath = path.join(root, 'textbook-sources/syrian-bac-2026-2027.json');
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const bookId = process.argv.find((arg) => arg.startsWith('--book='))?.slice(7);
const outputArg = process.argv.find((arg) => arg.startsWith('--output='))?.slice(9) || 'textbook-staging';
if (!bookId) throw new Error('مرّر --book=<book-id> لاختيار كتاب واحد في كل عملية.');
const book = catalog.books.find((item) => item.id === bookId);
if (!book) throw new Error(`معرّف الكتاب غير موجود: ${bookId}`);

const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const response = await fetch(book.sourceUrl, { redirect: 'follow', headers: { 'User-Agent': 'ATHEER-MASAR-Textbook-Importer/1.0' } });
if (!response.ok) throw new Error(`فشل تنزيل المصدر: HTTP ${response.status} — ${book.sourceUrl}`);
const bytes = new Uint8Array(await response.arrayBuffer());
if (bytes.length < 1024 || new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') {
  throw new Error('الاستجابة ليست ملف PDF صالحاً أو أن حجمها غير منطقي.');
}
const pdfByteLength = bytes.byteLength;
const sha256 = createHash('sha256').update(bytes).digest('hex');
const pdf = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false }).promise;
const pages = [];
const pageAudit = [];
let textPages = 0;
let pagesWithImages = 0;
let imageOnlyCandidates = 0;
let lowTextPages = 0;
let possibleTablePages = 0;
const coverText = [];

const imageOperatorNames = [
  'paintImageXObject', 'paintImageXObjectRepeat', 'paintInlineImageXObject',
  'paintInlineImageXObjectGroup', 'paintImageMaskXObject',
  'paintImageMaskXObjectGroup', 'paintSolidColorImageMask', 'paintJpegXObject',
];
const drawingOperatorNames = ['constructPath', 'stroke', 'closeStroke', 'fill', 'eoFill', 'fillStroke', 'eoFillStroke', 'shadingFill'];
const imageOperatorIds = new Set(imageOperatorNames.map((name) => pdfjs.OPS[name]).filter(Number.isInteger));
const drawingOperatorIds = new Set(drawingOperatorNames.map((name) => pdfjs.OPS[name]).filter(Number.isInteger));

function buildAcademicToc(structure, totalPages) {
  if (!Array.isArray(structure) || !structure.length) return null;
  return structure.map((module, moduleIndex) => {
    const moduleEnd = structure[moduleIndex + 1]?.startPage - 1 || totalPages;
    const units = Array.isArray(module.units) ? module.units : [];
    return {
      id: `module-${moduleIndex + 1}`,
      title: module.title,
      startPage: module.startPage,
      endPage: moduleEnd,
      lessons: units.map((unit, unitIndex) => ({
        id: `module-${moduleIndex + 1}-lesson-${unitIndex + 1}`,
        title: unit.title,
        startPage: unit.startPage,
        endPage: units[unitIndex + 1]?.startPage - 1 || moduleEnd,
      })),
    };
  });
}

for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  const lines = [];
  const rowItemCounts = new Map();
  const xPositions = new Map();
  let previousY = null;
  let currentLine = '';
  let textItemCount = 0;
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    textItemCount++;
    const y = Math.round(item.transform?.[5] ?? 0);
    const x = Math.round((item.transform?.[4] ?? 0) / 8) * 8;
    const rowKey = String(Math.round(y / 3) * 3);
    rowItemCounts.set(rowKey, (rowItemCounts.get(rowKey) || 0) + 1);
    xPositions.set(x, (xPositions.get(x) || 0) + 1);
    if (previousY !== null && Math.abs(y - previousY) > 3 && currentLine.trim()) {
      lines.push(currentLine.trim());
      currentLine = '';
    }
    currentLine += (currentLine ? ' ' : '') + item.str.trim();
    previousY = y;
  }
  if (currentLine.trim()) lines.push(currentLine.trim());
  const text = lines.join('\n').replace(/[\\t ]+/g, ' ').trim();
  const textChars = text.length;
  const hasSearchableText = textChars >= 20;
  if (hasSearchableText) textPages++;
  if (pageNumber <= 5) coverText.push(text);

  const operatorList = await page.getOperatorList();
  const imageObjectCount = operatorList.fnArray.reduce((count, operator) => count + (imageOperatorIds.has(operator) ? 1 : 0), 0);
  const drawingOperatorCount = operatorList.fnArray.reduce((count, operator) => count + (drawingOperatorIds.has(operator) ? 1 : 0), 0);
  const rowColumns = new Map();
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const y = Math.round(item.transform?.[5] ?? 0);
    const x = Math.round((item.transform?.[4] ?? 0) / 12) * 12;
    const rowKey = String(Math.round(y / 3) * 3);
    if (!rowColumns.has(rowKey)) rowColumns.set(rowKey, new Set());
    rowColumns.get(rowKey).add(x);
  }
  const rowsWithThreeColumns = [...rowColumns.values()].filter((columns) => columns.size >= 3);
  const recurringColumns = new Map();
  for (const columns of rowColumns.values()) {
    for (const x of columns) recurringColumns.set(x, (recurringColumns.get(x) || 0) + 1);
  }
  const recurringColumnCount = [...recurringColumns.values()].filter((rows) => rows >= 5).length;
  const possibleTableLayout = rowsWithThreeColumns.length >= 5 && recurringColumnCount >= 3;
  const classification = !hasSearchableText
    ? (imageObjectCount > 0 ? 'image-only-candidate' : 'low-text-candidate')
    : (imageObjectCount > 0 ? 'text-and-image' : 'text');
  const needsVisualReview = imageObjectCount > 0 || !hasSearchableText || possibleTableLayout;

  if (imageObjectCount > 0) pagesWithImages++;
  if (!hasSearchableText) lowTextPages++;
  if (!hasSearchableText && imageObjectCount > 0) imageOnlyCandidates++;
  if (possibleTableLayout) possibleTablePages++;
  pageAudit.push({
    pageNumber,
    textChars,
    textItemCount,
    imageObjectCount,
    drawingOperatorCount,
    possibleTableLayout,
    classification,
    needsVisualReview,
  });

  pages.push({
    pageNumber,
    title: lines[0]?.slice(0, 120) || `صفحة ${pageNumber}`,
    blocks: text
      ? text.split(/\n{1,}/).map((paragraph) => ({ type: 'paragraph', text: paragraph.trim() })).filter((block) => block.text)
      : [{ type: 'callout', tone: 'warning', label: 'صفحة تحتاج معالجة بصرية', text: 'لم يُستخرج نص قابل للقراءة آلياً من هذه الصفحة؛ قد تحتوي صورة أو خريطة أو جدولاً أو تكون فارغة، ويلزم فحصها بصرياً.' }],
    visualAudit: {
      imageObjectCount,
      drawingOperatorCount,
      classification,
      possibleTableLayout,
      needsVisualReview,
    },
  });
  page.cleanup();
}
const searchableRatio = textPages / pdf.numPages;
const cover = coverText.join('\n');
const yearMatch = cover.match(/(?:20[0-9]{2})\s*[-–/]\s*(20[0-9]{2})|(?:20[0-9]{2})/);
const printYear = yearMatch?.[0]?.replace(/\s/g, '') || 'غير مذكورة';
const safeBook = book.id.replace(/[^a-z0-9-]/g, '');
const outputDir = path.resolve(root, outputArg, safeBook);
await mkdir(outputDir, { recursive: true });
const academicToc = buildAcademicToc(book.academicStructure, pdf.numPages);
const chapter = {
  bookId: book.id,
  chapterId: 'all-pages',
  version: 1,
  ...(academicToc ? { academicStructure: academicToc } : {}),
  lessons: pages.map((page) => ({
    id: `page-${page.pageNumber}`,
    title: page.title || `صفحة ${page.pageNumber}`,
    startPage: page.pageNumber,
    endPage: page.pageNumber,
    pages: [page],
  })),
};
const manifest = {
  id: book.id,
  title: book.title,
  subject: book.subject,
  tracks: book.tracks,
  academicYear: catalog.academicYear,
  ...(book.part ? { part: book.part } : {}),
  version: 1,
  contentHash: sha256,
  totalPages: pdf.numPages,
  estimatedSizeKB: Math.ceil(JSON.stringify(chapter).length / 1024),
  sourceUrl: book.sourceUrl,
  printYear,
  verificationNote: `استخراج أولي من رابط على نطاق المركز الوطني. لم تُراجع الطبعة بصرياً أو تُطابق صفحةً بصفحة؛ صفحات الصور/المسح الضوئي تحتاج معالجة منفصلة. تغطية النص: ${Math.round(searchableRatio * 100)}% من الصفحات. أُضيف رصد آلي لعناصر الصور والصفحات ضعيفة النص والتخطيطات الشبيهة بالجداول، ولا يغني عن المراجعة البصرية.`,
  toc: academicToc || [{ id: 'all-pages', title: 'صفحات الكتاب', startPage: 1, endPage: pdf.numPages, lessons: pages.map((page) => ({ id: `page-${page.pageNumber}`, title: page.title, startPage: page.pageNumber, endPage: page.pageNumber })) }],
};
await writeFile(path.join(outputDir, 'chapter-all-pages.json'), JSON.stringify(chapter));
await writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await writeFile(path.join(outputDir, 'source-audit.json'), JSON.stringify({
  bookId: book.id, sourceUrl: book.sourceUrl, finalUrl: response.url,
  httpStatus: response.status, bytes: pdfByteLength, sha256, pages: pdf.numPages,
  pagesWithExtractedText: textPages, searchableRatio,
  coverSample: cover.slice(0, 5000), printYear,
  visualSummary: {
    pagesWithImages, imageOnlyCandidates, lowTextPages,
    possibleTablePages,
    pagesRequiringVisualReview: pageAudit.filter((item) => item.needsVisualReview).map((item) => item.pageNumber),
  },
  pageAudit,
  approval: 'pending-human-review',
}, null, 2) + '\n');
console.log(JSON.stringify({
  bookId: book.id, pages: pdf.numPages, pagesWithText: textPages,
  searchableRatio: Number(searchableRatio.toFixed(3)), bytes: pdfByteLength,
  sha256, printYear,
  visualSummary: { pagesWithImages, imageOnlyCandidates, lowTextPages, possibleTablePages },
  outputDir,
}, null, 2));
if (searchableRatio < 0.75) {
  throw new Error(`تغطية النص ${Math.round(searchableRatio * 100)}% فقط؛ لا يمكن اعتماد هذا الاستخراج النصي دون OCR/معالجة صور.`);
}
