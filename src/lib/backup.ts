import { db } from '../db';

export const BACKUP_TABLES = [
  'subjects',
  'tasks',
  'sessions',
  'exams',
  'questions',
  'attempts',
  'settings',
  'lessons',
  'cards',
  'marks',
  'results',
] as const;

export interface BackupBookFile {
  bookId: number;
  dataUrl: string;
}

export interface BackupFile {
  app: 'studyflow';
  version: 1 | 2;
  exportedAt: number;
  tables: Record<string, unknown[]>;
  /** لا تُضاف إلا عندما يختار المستخدم تضمين ملفات PDF. */
  bookFiles?: BackupBookFile[];
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  if (typeof blob.arrayBuffer === 'function') {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return `data:${blob.type || 'application/pdf'};base64,${btoa(binary)}`;
  }
  // Older WebViews may expose FileReader without Blob.arrayBuffer().
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('تعذّر قراءة ملف PDF'));
    reader.onerror = () => reject(new Error('تعذّر قراءة ملف PDF'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]+)?;base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) throw new Error('ملف PDF داخل النسخة الاحتياطية غير صالح');
  const binary = atob(match[2].replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: match[1] || 'application/pdf' });
}

/** ينشئ نسخة v2؛ ملفات PDF اختيارية لتقليل حجم النسخة عند الحاجة. */
export async function exportBackup(includeBookFiles = false): Promise<string> {
  const tables: Record<string, unknown[]> = {};
  for (const name of BACKUP_TABLES) tables[name] = await db.table(name).toArray();

  const file: BackupFile = { app: 'studyflow', version: 2, exportedAt: Date.now(), tables };
  if (includeBookFiles) {
    tables.books = await db.books.toArray();
    const storedFiles = await db.bookFiles.toArray();
    file.bookFiles = await Promise.all(storedFiles.map(async (item) => ({
      bookId: item.bookId,
      dataUrl: await blobToDataUrl(item.blob),
    })));
  }
  return JSON.stringify(file);
}

/** يتحقق من النص ويدعم نسخ v1 القديمة ونسخ v2 التي قد تتضمن ملفات الكتب. */
export function parseBackup(json: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('الملف ليس نسخة احتياطية صالحة');
  }
  const o = raw as Partial<BackupFile> | null;
  if (!o || o.app !== 'studyflow' || (o.version !== 1 && o.version !== 2) || typeof o.tables !== 'object' || o.tables === null)
    throw new Error('الملف ليس نسخة احتياطية من MASAR');
  for (const name of BACKUP_TABLES) {
    if (!Array.isArray(o.tables[name])) throw new Error(`النسخة ناقصة: الجدول «${name}» مفقود`);
  }
  if (o.version === 2 && o.bookFiles !== undefined) {
    if (!Array.isArray(o.bookFiles) || !Array.isArray(o.tables.books))
      throw new Error('بيانات ملفات الكتب في النسخة الاحتياطية غير مكتملة');
    for (const item of o.bookFiles) {
      if (!item || !Number.isInteger(item.bookId) || typeof item.dataUrl !== 'string')
        throw new Error('أحد ملفات PDF في النسخة الاحتياطية غير صالح');
    }
  }
  return o as BackupFile;
}

/** يستبدل بيانات الدراسة؛ يستبدل ملفات الكتب فقط إذا احتوت النسخة عليها صراحةً. */
export async function importBackup(file: BackupFile): Promise<void> {
  const includesBooks = file.version === 2 && Array.isArray(file.tables.books) && Array.isArray(file.bookFiles);
  const tableNames: string[] = includesBooks ? [...BACKUP_TABLES, 'books'] : [...BACKUP_TABLES];
  const transactionTables = tableNames.map((name) => db.table(name));
  if (includesBooks) transactionTables.push(db.bookFiles as unknown as (typeof transactionTables)[number]);

  await db.transaction('rw', transactionTables, async () => {
    for (const name of tableNames) {
      const table = db.table(name);
      await table.clear();
      const rows = file.tables[name];
      if (rows.length > 0) await table.bulkPut(rows);
    }
    if (includesBooks) {
      await db.bookFiles.clear();
      const restoredFiles = await Promise.all((file.bookFiles ?? []).map(async (item) => ({
        bookId: item.bookId,
        blob: dataUrlToBlob(item.dataUrl),
      })));
      if (restoredFiles.length > 0) await db.bookFiles.bulkPut(restoredFiles);
    }
  });
}
