import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { useApp } from '../store';
import { exportBackup, importBackup, parseBackup } from './backup';

beforeEach(async () => {
  await db.delete();
  await db.open();
  useApp.setState({ ready: false });
  await useApp.getState().init();
});

describe('backup', () => {
  it('round-trips data through export and import', async () => {
    await useApp.getState().addTask({ title: 'مهمة', subjectId: null, date: '2026-11-02', minutes: 20 });
    await useApp.getState().addCard({ subjectId: null, category: 'term', front: 'س', back: 'ج' });
    const json = await exportBackup();

    await useApp.getState().resetAll();
    expect(useApp.getState().tasks).toHaveLength(0);

    await useApp.getState().importBackupText(json);
    expect(useApp.getState().tasks.map((t) => t.title)).toEqual(['مهمة']);
    expect(useApp.getState().cards).toHaveLength(1);
    expect(useApp.getState().subjects.length).toBeGreaterThan(0);
  });

  it('does not export or restore a device-local running timer deadline', async () => {
    await db.settings.update('app', {
      timerSnapshot: {
        mode: 'focus', running: true, endAt: Date.now() + 60_000,
        remainingMs: 60_000, subjectId: null, cycles: 2,
      },
    });
    const backup = parseBackup(await exportBackup());
    expect((backup.tables.settings[0] as Record<string, unknown>).timerSnapshot).toBeUndefined();

    await importBackup(backup);
    expect((await db.settings.get('app'))?.timerSnapshot).toBeUndefined();
  });

  it('optionally restores PDF book files when they are included', async () => {
    const bookId = await db.books.add({
      subjectId: null, title: 'كتاب تجريبي', unit: '', lesson: '',
      fileName: 'sample.pdf', size: 10, addedAt: 1,
    });
    const sourceBlob = new Blob(['%PDF-test'], { type: 'application/pdf' });
    // fake-indexeddb returns a cross-realm Blob that jsdom's FileReader cannot consume.
    // Supply a browser-realm Blob at the export boundary; capture the decoded Blob before IDB cloning on restore.
    const filesRead = vi.spyOn(db.bookFiles, 'toArray').mockResolvedValue([{ bookId, blob: sourceBlob }]);
    const json = await exportBackup(true);
    filesRead.mockRestore();

    await db.books.clear();
    await db.bookFiles.clear();
    let restoredFiles: { bookId: number; blob: Blob }[] = [];
    const originalBulkPut = db.bookFiles.bulkPut.bind(db.bookFiles);
    const bulkPut = vi.spyOn(db.bookFiles, 'bulkPut').mockImplementation((items) => {
      restoredFiles = items as { bookId: number; blob: Blob }[];
      return originalBulkPut(items);
    });
    await useApp.getState().importBackupText(json);
    bulkPut.mockRestore();

    expect(restoredFiles).toHaveLength(1);
    const restoredText = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('تعذّرت قراءة ملف الاختبار'));
      reader.readAsText(restoredFiles[0].blob);
    });
    expect(restoredText).toBe('%PDF-test');
    expect((await db.books.get(bookId))?.fileName).toBe('sample.pdf');
  });

  it('always restores book metadata even when PDF files are excluded', async () => {
    const bookId = await db.books.add({
      subjectId: null, title: 'كتاب بلا مرفق', unit: 'الوحدة الأولى', lesson: 'الدرس الأول',
      fileName: 'book.pdf', size: 100, addedAt: 10,
    });
    await db.bookFiles.put({ bookId, blob: new Blob(['%PDF-test'], { type: 'application/pdf' }) });

    const backup = parseBackup(await exportBackup(false));
    expect(backup.version).toBe(3);
    expect(backup.tables.books).toHaveLength(1);
    expect(backup.bookFiles).toBeUndefined();

    await db.books.clear();
    await db.bookFiles.clear();
    await importBackup(backup);

    expect((await db.books.get(bookId))?.title).toBe('كتاب بلا مرفق');
    expect(await db.bookFiles.count()).toBe(0);
  });

  it('preserves matching local PDFs when restoring a metadata-only backup', async () => {
    const bookId = await db.books.add({
      subjectId: null, title: 'كتاب محلي', unit: '', lesson: '',
      fileName: 'local.pdf', size: 9, addedAt: 20,
    });
    await db.bookFiles.put({ bookId, blob: new Blob(['%PDF-local'], { type: 'application/pdf' }) });

    await useApp.getState().importBackupText(await exportBackup(false));

    expect(await db.books.get(bookId)).toBeTruthy();
    expect(await db.bookFiles.get(bookId)).toBeTruthy();
  });

  it('keeps MASAR MEDICAL records out of backups and preserves them on restore', async () => {
    await db.medicalCards.add({
      cardKey: 'medical-card-private', college: 'Medicine', year: '1', subject: 'Anatomy',
      sourceName: 'medical-card-private.pdf', category: 'term', front: 'Card question', back: 'Card answer',
      createdAt: 1, dueAt: 1, intervalDays: 0, reps: 0, lastReviewedAt: null,
    });
    await db.medicalQuestions.add({
      questionKey: 'medical-question-private', college: 'Medicine', year: '1', subject: 'Anatomy',
      sourceName: 'medical-question-private.pdf', vignette: 'Fictional vignette', stem: 'Question?',
      options: ['A', 'B', 'C', 'D'], answerIndex: 0, explanations: ['a', 'b', 'c', 'd'],
      rationale: 'Rationale', learningPoint: 'Learning point', sourceQuote: '',
      createdAt: 1, attempts: 0, correctAttempts: 0, lastAttemptAt: null,
    });
    await db.medicalSimulations.add({
      caseTitle: 'medical-simulation-private', college: 'Medicine', year: '1', subject: 'Anatomy',
      score: 1, total: 4, createdAt: 1, completedAt: 1,
    });
    await db.medicalAnalyses.add({
      college: 'Medicine', year: '1', subject: 'Anatomy', sourceName: 'lecture.pdf',
      analysis: { summary: 'private medical study data' }, createdAt: 1,
    });
    const backup = await exportBackup();
    expect(backup).not.toContain('private medical study data');

    const parsed = parseBackup(backup);
    await importBackup(parsed);
    expect(await db.medicalCards.count()).toBe(1);
    expect(await db.medicalQuestions.count()).toBe(1);
    expect(await db.medicalSimulations.count()).toBe(1);
    expect(await db.medicalAnalyses.count()).toBe(1);
    expect((await db.medicalAnalyses.toArray())[0].analysis.summary).toBe('private medical study data');
  });

  it('rejects invalid files with Arabic messages', () => {
    expect(() => parseBackup('not json')).toThrow('الملف ليس نسخة احتياطية صالحة');
    expect(() => parseBackup('{"app":"other"}')).toThrow('ليس نسخة احتياطية من MASAR');
    expect(() =>
      parseBackup(JSON.stringify({ app: 'studyflow', version: 1, exportedAt: 0, tables: {} })),
    ).toThrow('النسخة ناقصة');
  });

  it('importBackup replaces existing rows', async () => {
    const file = parseBackup(await exportBackup());
    await useApp.getState().addTask({ title: 'جديدة', subjectId: null, date: '2026-11-02', minutes: 5 });
    await importBackup(file);
    expect(await db.tasks.count()).toBe(0);
  });
});
