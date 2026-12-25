import { db } from '../db';

/** الجداول التي تدخل في النسخة الاحتياطية. الكتب (ملفات PDF) خارجها لكبر حجمها. */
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

export interface BackupFile {
  app: 'studyflow';
  version: 1;
  exportedAt: number;
  tables: Record<string, unknown[]>;
}

export async function exportBackup(): Promise<string> {
  const tables: Record<string, unknown[]> = {};
  for (const name of BACKUP_TABLES) tables[name] = await db.table(name).toArray();
  const file: BackupFile = { app: 'studyflow', version: 1, exportedAt: Date.now(), tables };
  return JSON.stringify(file);
}

/** حد أقصى لحجم ملف النسخة الاحتياطية قبل محاولة تحليله. */
export const MAX_BACKUP_CHARS = 20 * 1024 * 1024;
const MAX_BACKUP_ROWS = 100_000;
const MAX_TOTAL_BACKUP_ROWS = 250_000;
const PRIMARY_KEYS: Record<(typeof BACKUP_TABLES)[number], string> = {
  subjects: 'id',
  tasks: 'id',
  sessions: 'id',
  exams: 'id',
  questions: 'id',
  attempts: 'id',
  settings: 'key',
  lessons: 'id',
  cards: 'id',
  marks: 'subjectId',
  results: 'id',
};

/** يتحقق من النص ويرمي خطأ بالعربية إن لم يكن نسخة صالحة */
export function parseBackup(json: string): BackupFile {
  if (typeof json !== 'string' || json.length === 0 || json.length > MAX_BACKUP_CHARS) {
    throw new Error('حجم ملف النسخة الاحتياطية غير صالح أو يتجاوز الحد المسموح');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('الملف ليس نسخة احتياطية صالحة');
  }
  const o = raw as Partial<BackupFile> | null;
  if (
    !o ||
    typeof o !== 'object' ||
    o.app !== 'studyflow' ||
    o.version !== 1 ||
    !Number.isFinite(o.exportedAt) ||
    typeof o.tables !== 'object' ||
    o.tables === null ||
    Array.isArray(o.tables)
  ) {
    throw new Error('الملف ليس نسخة احتياطية صالحة من StudyFlow');
  }

  const tableNames = Object.keys(o.tables);
  if (tableNames.some((name) => !BACKUP_TABLES.includes(name as (typeof BACKUP_TABLES)[number]))) {
    throw new Error('النسخة تحتوي على جداول غير معروفة');
  }

  let totalRows = 0;
  for (const name of BACKUP_TABLES) {
    const rows = o.tables[name];
    if (!Array.isArray(rows)) throw new Error(`النسخة ناقصة: الجدول «${name}» مفقود`);
    if (rows.length > MAX_BACKUP_ROWS || (totalRows += rows.length) > MAX_TOTAL_BACKUP_ROWS) {
      throw new Error('النسخة الاحتياطية تحتوي على عدد سجلات يتجاوز الحد المسموح');
    }
    const key = PRIMARY_KEYS[name];
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row) || Object.getPrototypeOf(row) !== Object.prototype) {
        throw new Error(`النسخة تحتوي على سجل غير صالح في جدول «${name}»`);
      }
      const value = (row as Record<string, unknown>)[key];
      if (name === 'settings' ? value !== 'app' : typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
        throw new Error(`النسخة تحتوي على مفتاح غير صالح في جدول «${name}»`);
      }
    }
  }
  return o as BackupFile;
}

/** يستبدل بيانات التطبيق بمحتوى النسخة (الكتب لا تُمسّ) */
export async function importBackup(file: BackupFile): Promise<void> {
  await db.transaction('rw', BACKUP_TABLES.map((n) => db.table(n)), async () => {
    for (const name of BACKUP_TABLES) {
      const t = db.table(name);
      await t.clear();
      const rows = file.tables[name];
      if (rows.length > 0) await t.bulkPut(rows);
    }
  });
}
