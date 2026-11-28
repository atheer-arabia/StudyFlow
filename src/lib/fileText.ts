/**
 * استخراج النص من ملفات PDF و Word (docx) و Excel (xlsx) و txt/csv داخل المتصفح.
 * لا يُرفع الملف نفسه إلى أي خادم: يُرسل نصّه المقتطع فقط مع سؤال الطالب إلى المساعد.
 * المكتبات الثقيلة تُحمَّل عند الحاجة فقط حتى لا يثقل التطبيق.
 */

export type FileKind = 'pdf' | 'docx' | 'xlsx' | 'text';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 ميغابايت
export const MAX_TEXT_CHARS = 8000; // حد النص المرسل إلى المساعد
export const ACCEPT = '.pdf,.docx,.xlsx,.txt,.csv,image/jpeg,image/png,image/webp';

const MAX_PDF_PAGES = 60;
const MAX_SHEETS = 8;
const MAX_ROWS = 400;

export interface ExtractedFile {
  name: string;
  text: string;
  /** هل اقتُطع النص لطوله */
  truncated: boolean;
  /** طول النص الأصلي قبل الاقتطاع */
  originalChars: number;
}

export class FileTextError extends Error {}

export interface ExtractedImage {
  name: string;
  text: string;
  truncated: false;
  imageDataUrl: string;
}

/** يضغط الصورة محلياً قبل إرسالها إلى نموذج الرؤية؛ لا تُرفع الصورة الأصلية. */
export async function extractImageData(file: File): Promise<ExtractedImage> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new FileTextError('الصور المدعومة: JPG وPNG وWebP.');
  }
  if (file.size > MAX_FILE_BYTES) throw new FileTextError('الصورة كبيرة (الحد 10 ميغابايت).');

  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new FileTextError('تعذّرت قراءة الصورة.'));
    reader.onerror = () => reject(new FileTextError('تعذّرت قراءة الصورة.'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new FileTextError('ملف الصورة غير صالح.'));
    element.src = source;
  });
  const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new FileTextError('تعذّر تجهيز الصورة على هذا الجهاز.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  if (dataUrl.length > 2_400_000) dataUrl = canvas.toDataURL('image/jpeg', 0.58);
  if (dataUrl.length > 2_800_000) throw new FileTextError('تعذّر ضغط الصورة إلى الحجم المسموح. اختر صورة أصغر.');
  return { name: file.name.slice(0, 80), text: '', truncated: false, imageDataUrl: dataUrl };
}


export function detectKind(fileName: string): FileKind | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'txt' || ext === 'csv') return 'text';
  return null;
}

/** يوحّد المسافات والأسطر الفارغة */
export function normalizeText(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function clipText(text: string, max: number = MAX_TEXT_CHARS): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  return { text: text.slice(0, max), truncated: true };
}

/** يحوّل صفوف جدول إلى نص: خلايا مفصولة بـ « | » وكل صف في سطر */
export function rowsToText(rows: readonly (readonly unknown[])[], maxRows = MAX_ROWS): string {
  return rows
    .slice(0, maxRows)
    .map((row) => row.map((c) => (c === null || c === undefined ? '' : String(c).trim())).join(' | ').replace(/(\s\|\s)+$/g, ''))
    .filter((line) => line.trim() !== '')
    .join('\n');
}

async function readPdf(file: File): Promise<{ text: string; truncated: boolean }> {
  // @ts-ignore: مسار النسخة القديمة (legacy) يدعم متصفحات أكثر
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // @ts-ignore: ‎?url يعيد عنوان ملف العامل (worker) من Vite
  const worker = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default as string;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;

  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = Math.min(doc.numPages, MAX_PDF_PAGES);
  let out = '';
  let stoppedEarly = false;
  try {
    for (let p = 1; p <= pages; p++) {
      const page = await doc.getPage(p);
      try {
        const content = await page.getTextContent();
        out +=
          (content.items as { str?: string; hasEOL?: boolean }[])
            .map((it) => (typeof it.str === 'string' ? it.str + (it.hasEOL ? '\n' : ' ') : ''))
            .join('') + '\n\n';
      } finally {
        page.cleanup();
      }
      if (out.length > MAX_TEXT_CHARS * 3) {
        stoppedEarly = p < doc.numPages;
        break;
      }
    }
    return { text: out, truncated: doc.numPages > pages || stoppedEarly };
  } finally {
    await doc.destroy();
  }
}

const MAX_BOOK_BYTES = 40 * 1024 * 1024; // الكتب أكبر من الملفات العادية
const MAX_BOOK_PAGES = 800;

/** يقرأ كل صفحة من PDF على حدة (للكتب). النص يُستخرج محلياً ولا يُرفع الملف. */
export async function extractPdfPages(file: File, onProgress?: (page: number, total: number) => void): Promise<string[]> {
  if (detectKind(file.name) !== 'pdf') throw new FileTextError('اختر ملف PDF.');
  if (file.size > MAX_BOOK_BYTES) throw new FileTextError('الكتاب كبير (الحد 40 ميغابايت).');
  try {
    // @ts-ignore: مسار النسخة القديمة (legacy) يدعم متصفحات أكثر
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    // @ts-ignore: ‎?url يعيد عنوان ملف العامل (worker) من Vite
    const worker = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default as string;
    pdfjs.GlobalWorkerOptions.workerSrc = worker;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    try {
      if (doc.numPages > MAX_BOOK_PAGES) {
        throw new FileTextError(`الكتاب يحتوي على أكثر من ${MAX_BOOK_PAGES} صفحة؛ قسّمه إلى ملفات أصغر ثم أعد المحاولة.`);
      }
      const total = doc.numPages;
      const pages: string[] = [];
      for (let p = 1; p <= total; p++) {
        const page = await doc.getPage(p);
        try {
          const content = await page.getTextContent();
          const text = (content.items as { str?: string; hasEOL?: boolean }[])
            .map((it) => (typeof it.str === 'string' ? it.str + (it.hasEOL ? '\n' : ' ') : ''))
            .join('');
          // NFKC يحوّل أشكال الحروف العربية المتصلة (Presentation Forms) إلى حروفها العادية
          pages.push(normalizeText(text.normalize('NFKC')));
        } finally {
          page.cleanup();
        }
        onProgress?.(p, total);
      }
      return pages;
    } finally {
      await doc.destroy();
    }
  } catch (error) {
    if (error instanceof FileTextError) throw error;
    throw new FileTextError('تعذّرت قراءة الكتاب. تأكد أنه PDF سليم وغير محمي بكلمة سر.');
  }
}

async function readDocx(file: File): Promise<string> {
  // @ts-ignore: نسخة المتصفح من mammoth
  const mod = await import('mammoth/mammoth.browser');
  const mammoth = (mod as { default?: unknown }).default ?? mod;
  const res = await (mammoth as { extractRawText: (o: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }> }).extractRawText({
    arrayBuffer: await file.arrayBuffer(),
  });
  return res.value;
}

async function readXlsx(file: File): Promise<{ text: string; truncated: boolean }> {
  // @ts-ignore: read-excel-file
  const mod = await import('read-excel-file');
  const read = ((mod as { default?: unknown }).default ?? mod) as (
    f: File,
    o?: { sheet?: string | number; getSheets?: boolean },
  ) => Promise<unknown[][] | { name: string }[]>;

  const sheets = (await read(file, { getSheets: true })) as { name: string }[];
  const parts: string[] = [];
  let truncated = sheets.length > MAX_SHEETS;
  for (const s of sheets.slice(0, MAX_SHEETS)) {
    const rows = (await read(file, { sheet: s.name })) as unknown[][];
    if (rows.length > MAX_ROWS) truncated = true;
    const text = rowsToText(rows);
    if (text) parts.push(`## ورقة: ${s.name}\n${text}`);
  }
  return { text: parts.join('\n\n'), truncated };
}

export async function extractFileText(file: File): Promise<ExtractedFile> {
  const kind = detectKind(file.name);
  if (!kind) {
    throw new FileTextError('نوع الملف غير مدعوم. المدعوم: PDF و Word (docx) و Excel (xlsx) و txt و csv.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new FileTextError('الملف كبير (الحد 10 ميغابايت).');
  }

  let raw: string;
  let sourceTruncated = false;
  try {
    if (kind === 'pdf' || kind === 'xlsx') {
      const result = kind === 'pdf' ? await readPdf(file) : await readXlsx(file);
      raw = result.text;
      sourceTruncated = result.truncated;
    } else {
      raw = kind === 'docx' ? await readDocx(file) : await file.text();
    }
  } catch (e) {
    if (e instanceof FileTextError) throw e;
    throw new FileTextError('تعذّرت قراءة الملف. تأكد أنه سليم وغير محمي بكلمة سر.');
  }

  const full = normalizeText(raw);
  if (full.length < 20) {
    throw new FileTextError(
      kind === 'pdf'
        ? 'لا يوجد نص قابل للقراءة في هذا الـPDF. غالباً هو صور ممسوحة ضوئياً (سكان)، وهذا لا أستطيع قراءته.'
        : 'الملف فارغ أو لا يحتوي نصاً.',
    );
  }
  const { text, truncated } = clipText(full);
  return { name: file.name, text, truncated: truncated || sourceTruncated, originalChars: full.length };
}
