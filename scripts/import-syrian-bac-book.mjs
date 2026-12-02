#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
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
let vectorHeavyLayoutPages = 0;
let extractedImageAssets = 0;
let skippedImageCandidates = 0;
let duplicateImageCandidates = 0;
let totalImageAssetBytes = 0;
const coverText = [];
const imageAssetIds = new Set();
const imageHashes = new Map();
const imageAssetsDirName = 'assets';
const MAX_IMAGES_PER_PAGE = 12;
const MAX_IMAGES_PER_BOOK = 300;
const MAX_IMAGE_PIXELS = 20_000_000;
const MAX_IMAGE_DIMENSION = 1400;
const MAX_IMAGE_ASSET_BYTES = 1_200_000;
const MAX_TOTAL_IMAGE_BYTES = 90_000_000;
const MIN_IMAGE_WIDTH = 96;
const MIN_IMAGE_HEIGHT = 64;
const MIN_IMAGE_BYTES = 2048;

const imageOperatorNames = [
  'paintImageXObject', 'paintImageXObjectRepeat', 'paintInlineImageXObject',
  'paintInlineImageXObjectGroup', 'paintImageMaskXObject',
  'paintImageMaskXObjectGroup', 'paintSolidColorImageMask', 'paintJpegXObject',
];
const drawingOperatorNames = ['constructPath', 'stroke', 'closeStroke', 'fill', 'eoFill', 'fillStroke', 'eoFillStroke', 'shadingFill'];
const imageOperatorIds = new Set(imageOperatorNames.map((name) => pdfjs.OPS[name]).filter(Number.isInteger));
const drawingOperatorIds = new Set(drawingOperatorNames.map((name) => pdfjs.OPS[name]).filter(Number.isInteger));

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type);
  const body = Buffer.concat([typeBytes, Buffer.from(data)]);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  const checksum = (crc ^ 0xffffffff) >>> 0;
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length, 0);
  const crcBytes = Buffer.alloc(4); crcBytes.writeUInt32BE(checksum, 0);
  return Buffer.concat([length, body, crcBytes]);
}

function encodePng(image) {
  const width = Number(image?.width), height = Number(image?.height);
  const source = image?.data;
  if (!Number.isInteger(width) || !Number.isInteger(height) || !source) return null;
  if (width < MIN_IMAGE_WIDTH || height < MIN_IMAGE_HEIGHT || width * height > MAX_IMAGE_PIXELS) return null;
  const data = Buffer.from(source.buffer || source, source.byteOffset || 0, source.byteLength ?? source.length);
  const kind = image.kind;
  let rgba;
  if (kind === 3 && data.length >= width * height * 4) {
    rgba = data.subarray(0, width * height * 4);
  } else if (kind === 2 && data.length >= width * height * 3) {
    rgba = Buffer.alloc(width * height * 4);
    for (let src = 0, dst = 0; src < width * height * 3; src += 3, dst += 4) {
      rgba[dst] = data[src]; rgba[dst + 1] = data[src + 1]; rgba[dst + 2] = data[src + 2]; rgba[dst + 3] = 255;
    }
  } else if (kind === 1 && data.length >= width * height) {
    rgba = Buffer.alloc(width * height * 4);
    for (let src = 0, dst = 0; src < width * height; src++, dst += 4) {
      rgba[dst] = data[src]; rgba[dst + 1] = data[src]; rgba[dst + 2] = data[src]; rgba[dst + 3] = 255;
    }
  } else if (data.length >= width * height * 4) {
    rgba = data.subarray(0, width * height * 4);
  } else return null;

  // Downscale large scans and quantize to a compact 3-3-2 palette PNG.
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height));
  const outputWidth = Math.max(1, Math.round(width * scale));
  const outputHeight = Math.max(1, Math.round(height * scale));
  const scanlines = Buffer.alloc((outputWidth + 1) * outputHeight);
  const palette = Buffer.alloc(256 * 3);
  for (let index = 0; index < 256; index++) {
    palette[index * 3] = Math.round(((index >> 5) & 7) * 255 / 7);
    palette[index * 3 + 1] = Math.round(((index >> 2) & 7) * 255 / 7);
    palette[index * 3 + 2] = Math.round((index & 3) * 255 / 3);
  }
  for (let y = 0; y < outputHeight; y++) {
    const row = y * (outputWidth + 1);
    scanlines[row] = 0;
    const sourceY = Math.min(height - 1, Math.floor(y / scale));
    for (let x = 0; x < outputWidth; x++) {
      const sourceX = Math.min(width - 1, Math.floor(x / scale));
      const sourceIndex = (sourceY * width + sourceX) * 4;
      const alpha = rgba[sourceIndex + 3] / 255;
      const red = Math.round(rgba[sourceIndex] * alpha + 255 * (1 - alpha));
      const green = Math.round(rgba[sourceIndex + 1] * alpha + 255 * (1 - alpha));
      const blue = Math.round(rgba[sourceIndex + 2] * alpha + 255 * (1 - alpha));
      scanlines[row + 1 + x] = ((red >> 5) << 5) | ((green >> 5) << 2) | (blue >> 6);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(outputWidth, 0); header.writeUInt32BE(outputHeight, 4);
  header[8] = 8; header[9] = 3; header[10] = 0; header[11] = 0; header[12] = 0;
  return { bytes: Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header), pngChunk('PLTE', palette),
    pngChunk('IDAT', deflateSync(scanlines, { level: 9 })), pngChunk('IEND', Buffer.alloc(0)),
  ]), width: outputWidth, height: outputHeight };
}

function isDecorativeOrLowValue(image, encoded) {
  if (!encoded || encoded.bytes.length < MIN_IMAGE_BYTES) return true;
  const ratio = encoded.width / encoded.height;
  // Discard very thin strips that are usually rules, separators, or repeated page ornaments.
  if (ratio > 12 || ratio < 1 / 12) return true;
  return false;
}

async function resolveImageObject(page, operator, args) {
  const value = args?.[0];
  if (value && typeof value === 'object' && (value.data || value.bitmap)) return value;
  if (typeof value === 'string') {
    for (const collection of [page.objs, page.commonObjs]) {
      try {
        if (collection?.has?.(value)) return collection.get(value);
        const resolved = collection?.get?.(value);
        if (resolved && typeof resolved === 'object') return resolved;
      } catch { /* The object may not have been resolved by this page. */ }
    }
  }
  return null;
}

async function extractPageImages(page, pageNumber, operatorList, outputDir) {
  const extracted = [];
  const seenOnPage = new Set();
  if (imageAssetIds.size >= MAX_IMAGES_PER_BOOK) {
    skippedImageCandidates += 1;
    return extracted;
  }
  const imageOps = new Set([
    pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintImageXObjectRepeat,
    pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintInlineImageXObjectGroup,
    // Image-mask operators are alpha/stencil masks rather than useful page illustrations.
    pdfjs.OPS.paintJpegXObject,
  ].filter(Number.isInteger));
  for (let index = 0; index < operatorList.fnArray.length; index++) {
    if (extracted.length >= MAX_IMAGES_PER_PAGE || imageAssetIds.size >= MAX_IMAGES_PER_BOOK) break;
    if (!imageOps.has(operatorList.fnArray[index])) continue;
    const image = await resolveImageObject(page, operatorList.fnArray[index], operatorList.argsArray[index]);
    const encoded = encodePng(image);
    if (isDecorativeOrLowValue(image, encoded)) {
      skippedImageCandidates++;
      continue;
    }
    const hash = createHash('sha256').update(encoded.bytes).digest('hex');
    let assetId = imageHashes.get(hash);
    if (assetId) {
      duplicateImageCandidates++;
    } else {
      if (encoded.bytes.length > MAX_IMAGE_ASSET_BYTES || totalImageAssetBytes + encoded.bytes.length > MAX_TOTAL_IMAGE_BYTES) {
        skippedImageCandidates++;
        continue;
      }
      assetId = `img-${hash.slice(0, 20)}`;
      imageHashes.set(hash, assetId);
      imageAssetIds.add(assetId);
      totalImageAssetBytes += encoded.bytes.length;
      await mkdir(path.join(outputDir, imageAssetsDirName), { recursive: true });
      await writeFile(path.join(outputDir, imageAssetsDirName, `${assetId}.png`), encoded.bytes);
      extractedImageAssets++;
    }
    // Do not emit the same illustration repeatedly when the PDF paints it more than once on a page.
    if (seenOnPage.has(assetId)) continue;
    seenOnPage.add(assetId);
    extracted.push({
      type: 'image',
      assetId,
      alt: `صورة مستخرجة من الصفحة ${pageNumber}`,
      sourcePage: pageNumber,
      width: encoded.width,
      height: encoded.height,
      sha256: hash,
    });
  }
  return extracted;
}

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
  let previousY = null;
  let currentLine = '';
  let textItemCount = 0;
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    textItemCount++;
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
  const textChars = text.length;
  const hasSearchableText = textChars >= 20;
  if (hasSearchableText) textPages++;
  if (pageNumber <= 5) coverText.push(text);

  const operatorList = await page.getOperatorList();
  const imageObjectCount = operatorList.fnArray.reduce((count, operator) => count + (imageOperatorIds.has(operator) ? 1 : 0), 0);
  const drawingOperatorCount = operatorList.fnArray.reduce((count, operator) => count + (drawingOperatorIds.has(operator) ? 1 : 0), 0);
  // Vector-heavy pages may contain tables, maps, charts, or diagrams; this is a review hint, not a confirmed table label.
  const vectorHeavyLayoutCandidate = drawingOperatorCount >= 80;
  const extractedImages = await extractPageImages(page, pageNumber, operatorList, path.resolve(root, outputArg, book.id.replace(/[^a-z0-9-]/g, '')));
  const classification = !hasSearchableText
    ? (imageObjectCount > 0 ? 'image-only-candidate' : 'low-text-candidate')
    : (imageObjectCount > 0 ? 'text-and-image' : 'text');
  const needsVisualReview = imageObjectCount > 0 || !hasSearchableText || vectorHeavyLayoutCandidate;

  if (imageObjectCount > 0) pagesWithImages++;
  if (!hasSearchableText) lowTextPages++;
  if (!hasSearchableText && imageObjectCount > 0) imageOnlyCandidates++;
  if (vectorHeavyLayoutCandidate) vectorHeavyLayoutPages++;
  const humanReview = {
    status: 'pending',
    visualContent: 'not-reviewed',
    pageNumberMatch: 'not-reviewed',
    editionMatch: 'not-reviewed',
    exclusionReason: null,
    reviewer: null,
    reviewedAt: null,
    notes: '',
  };
  pageAudit.push({
    pageNumber,
    humanReview,
    textChars,
    textItemCount,
    imageObjectCount,
    drawingOperatorCount,
    vectorHeavyLayoutCandidate,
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
      humanReview: { ...humanReview },
      imageObjectCount,
      drawingOperatorCount,
      classification,
      vectorHeavyLayoutCandidate,
      needsVisualReview,
    },
  });
  // Keep the page-to-asset relationship in the structured chapter as well as the audit.
  pages[pages.length - 1].blocks.push(...extractedImages);
  pages[pages.length - 1].visualAudit.extractedImageCount = extractedImages.length;
  pageAudit[pageAudit.length - 1].extractedImageAssetIds = extractedImages.map((image) => image.assetId);
  pageAudit[pageAudit.length - 1].extractedImageCount = extractedImages.length;
  page.cleanup();
}
// Remove assets painted on a large fraction of pages: these are usually repeated PDF ornaments, masks, or template marks.
const repeatedDecorationThresholdPages = Math.max(8, Math.ceil(pdf.numPages * 0.15));
const assetPageUsage = new Map();
for (const page of pages) {
  for (const block of page.blocks.filter((item) => item.type === 'image')) {
    if (!assetPageUsage.has(block.assetId)) assetPageUsage.set(block.assetId, new Set());
    assetPageUsage.get(block.assetId).add(page.pageNumber);
  }
}
const repeatedDecorationAssetIds = new Set(
  [...assetPageUsage.entries()]
    .filter(([, pageSet]) => pageSet.size >= repeatedDecorationThresholdPages)
    .map(([assetId]) => assetId),
);
if (repeatedDecorationAssetIds.size) {
  for (const page of pages) {
    page.blocks = page.blocks.filter((block) => block.type !== 'image' || !repeatedDecorationAssetIds.has(block.assetId));
    page.visualAudit.extractedImageCount = page.blocks.filter((block) => block.type === 'image').length;
  }
  for (const audit of pageAudit) {
    audit.extractedImageAssetIds = (audit.extractedImageAssetIds || []).filter((assetId) => !repeatedDecorationAssetIds.has(assetId));
    audit.extractedImageCount = audit.extractedImageAssetIds.length;
  }
  for (const assetId of repeatedDecorationAssetIds) {
    await rm(path.join(root, outputArg, book.id.replace(/[^a-z0-9-]/g, ''), imageAssetsDirName, `${assetId}.png`), { force: true });
  }
}
const retainedImageAssets = imageAssetIds.size - repeatedDecorationAssetIds.size;

const searchableRatio = textPages / pdf.numPages;
const cover = coverText.join('\n');
const yearRanges = [...cover.matchAll(/(20[0-9]{2})\s*[-–/]\s*(20[0-9]{2})/g)];
const normalizeYearRange = (first, second) => {
  const years = [Number(first), Number(second)].sort((a, b) => a - b);
  return `${years[0]}–${years[1]}`;
};
// Keep the cover's academic-year range separate from the first-printing year.
const coverAcademicYear = yearRanges[0]
  ? normalizeYearRange(yearRanges[0][1], yearRanges[0][2])
  : 'غير محددة';
const firstPrintMatch = cover.match(/طبع\s+أول\s+مرة[^\n]{0,80}?(20[0-9]{2})\s*[-–/]\s*(20[0-9]{2})/);
const printYear = firstPrintMatch
  ? normalizeYearRange(firstPrintMatch[1], firstPrintMatch[2])
  : 'غير محددة';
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
  coverAcademicYear,
  ...(Array.isArray(book.tocWarnings) && book.tocWarnings.length ? { tocWarnings: book.tocWarnings } : {}),
  verificationNote: `استخراج أولي من رابط على نطاق المركز الوطني. لم تُراجع الطبعة بصرياً أو تُطابق صفحةً بصفحة؛ صفحات الصور/المسح الضوئي تحتاج معالجة منفصلة. تغطية النص: ${Math.round(searchableRatio * 100)}% من الصفحات. أُضيف رصد آلي لعناصر الصور والصفحات ضعيفة النص والتخطيطات الشبيهة بالجداول، ولا يغني عن المراجعة البصرية.`,
  toc: academicToc || [{ id: 'all-pages', title: 'صفحات الكتاب', startPage: 1, endPage: pdf.numPages, lessons: pages.map((page) => ({ id: `page-${page.pageNumber}`, title: page.title, startPage: page.pageNumber, endPage: page.pageNumber })) }],
};
await writeFile(path.join(outputDir, 'chapter-all-pages.json'), JSON.stringify(chapter));
await writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await writeFile(path.join(outputDir, 'source-audit.json'), JSON.stringify({
  bookId: book.id, sourceUrl: book.sourceUrl, finalUrl: response.url,
  httpStatus: response.status, bytes: pdfByteLength, sha256, pages: pdf.numPages,
  pagesWithExtractedText: textPages, searchableRatio,
  coverSample: cover.slice(0, 5000), printYear, coverAcademicYear,
  ...(Array.isArray(book.tocWarnings) && book.tocWarnings.length ? { tocWarnings: book.tocWarnings } : {}),
  visualSummary: {
    pagesWithImages, imageOnlyCandidates, lowTextPages,
    vectorHeavyLayoutCandidates: vectorHeavyLayoutPages,
    extractedImageAssets: retainedImageAssets, skippedImageCandidates, duplicateImageCandidates,
    repeatedDecorationAssets: repeatedDecorationAssetIds.size,
    repeatedDecorationThresholdPages,
    pagesRequiringVisualReview: pageAudit.filter((item) => item.needsVisualReview).map((item) => item.pageNumber),
  },
  pageAudit,
  approval: 'pending-human-review',
}, null, 2) + '\n');
console.log(JSON.stringify({
  bookId: book.id, pages: pdf.numPages, pagesWithText: textPages,
  searchableRatio: Number(searchableRatio.toFixed(3)), bytes: pdfByteLength,
  sha256, printYear,
  visualSummary: {
    pagesWithImages, imageOnlyCandidates, lowTextPages,
    vectorHeavyLayoutCandidates: vectorHeavyLayoutPages,
    extractedImageAssets: retainedImageAssets,
    skippedImageCandidates, duplicateImageCandidates,
    repeatedDecorationAssets: repeatedDecorationAssetIds.size,
    repeatedDecorationThresholdPages,
  },
  outputDir,
}, null, 2));
if (searchableRatio < 0.75) {
  throw new Error(`تغطية النص ${Math.round(searchableRatio * 100)}% فقط؛ لا يمكن اعتماد هذا الاستخراج النصي دون OCR/معالجة صور.`);
}
