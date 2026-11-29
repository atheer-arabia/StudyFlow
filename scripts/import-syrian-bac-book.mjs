#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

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
const sha256 = createHash('sha256').update(bytes).digest('hex');
const pdf = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false }).promise;
const pages = [];
let textPages = 0;
const coverText = [];
for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  const lines = [];
  let previousY = null;
  let currentLine = '';
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const y = Math.round(item.transform?.[5] ?? 0);
    if (previousY !== null && Math.abs(y - previousY) > 3 && currentLine.trim()) {
      lines.push(currentLine.trim());
      currentLine = '';
    }
    currentLine += (currentLine ? ' ' : '') + item.str.trim();
    previousY = y;
  }
  if (currentLine.trim()) lines.push(currentLine.trim());
  const text = lines.join('\n').replace(/[\\t ]+/g, ' ').trim();
  if (text.length >= 20) textPages++;
  if (pageNumber <= 5) coverText.push(text);
  pages.push({
    pageNumber,
    title: lines[0]?.slice(0, 120) || `صفحة ${pageNumber}`,
    blocks: text
      ? text.split(/\n{1,}/).map((paragraph) => ({ type: 'paragraph', text: paragraph.trim() })).filter((block) => block.text)
      : [{ type: 'callout', tone: 'warning', label: 'صفحة تحتاج معالجة بصرية', text: 'لم يُستخرج نص قابل للقراءة آلياً من هذه الصفحة؛ لا تُعد هذه الصفحة مكتملة.' }],
  });
  page.cleanup();
}
const searchableRatio = textPages / pdf.numPages;
const cover = coverText.join('\n');
const yearMatch = cover.match(/(?:20[0-9]{2})\\s*[-–/]\\s*(20[0-9]{2})|(?:20[0-9]{2})/);
const printYear = yearMatch?.[0]?.replace(/\\s/g, '') || 'غير مذكورة';
const safeBook = book.id.replace(/[^a-z0-9-]/g, '');
const outputDir = path.resolve(root, outputArg, safeBook);
await mkdir(outputDir, { recursive: true });
const chapter = {
  bookId: book.id,
  chapterId: 'all-pages',
  version: 1,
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
  verificationNote: `استخراج أولي من رابط على نطاق المركز الوطني. لم تُراجع الطبعة بصرياً أو تُطابق صفحةً بصفحة؛ صفحات الصور/المسح الضوئي تحتاج معالجة منفصلة. تغطية النص: ${Math.round(searchableRatio * 100)}% من الصفحات.`,
  toc: [{ id: 'all-pages', title: 'صفحات الكتاب', startPage: 1, endPage: pdf.numPages, lessons: pages.map((page) => ({ id: `page-${page.pageNumber}`, title: page.title, startPage: page.pageNumber, endPage: page.pageNumber })) }],
};
await writeFile(path.join(outputDir, 'chapter-all-pages.json'), JSON.stringify(chapter));
await writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await writeFile(path.join(outputDir, 'source-audit.json'), JSON.stringify({
  bookId: book.id, sourceUrl: book.sourceUrl, finalUrl: response.url,
  httpStatus: response.status, bytes: bytes.length, sha256, pages: pdf.numPages,
  pagesWithExtractedText: textPages, searchableRatio,
  coverSample: cover.slice(0, 5000), printYear,
  approval: 'pending-human-review',
}, null, 2) + '\n');
console.log(JSON.stringify({
  bookId: book.id, pages: pdf.numPages, pagesWithText: textPages,
  searchableRatio: Number(searchableRatio.toFixed(3)), bytes: bytes.length,
  sha256, printYear, outputDir,
}, null, 2));
if (searchableRatio < 0.75) {
  throw new Error(`تغطية النص ${Math.round(searchableRatio * 100)}% فقط؛ لا يمكن اعتماد هذا الاستخراج النصي دون OCR/معالجة صور.`);
}
