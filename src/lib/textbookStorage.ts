import Dexie, { type Table } from 'dexie';
import type {
  BookChapterContent, BookManifest, ReadingProgress, TextbookAsset,
  TextbookBookmark, TextHighlightAndNote,
} from './textbookContent';

export interface SearchIndexPosting {
  chapterId: string;
  lessonId: string;
  pageNumber: number;
  pageTitle: string;
  excerpt: string;
}
export interface SearchIndexRecord {
  bookId: string;
  version: number;
  /** Normalized token -> page postings; generated from structured chapter text. */
  terms: Record<string, SearchIndexPosting[]>;
}
type UserDataRecord =
  | { type: 'progress'; id: string; value: ReadingProgress }
  | { type: 'bookmark'; id: string; value: TextbookBookmark }
  | { type: 'note'; id: string; value: TextHighlightAndNote }
  | { type: 'completed'; id: string; value: { bookId: string; lessonId: string; completedAt: number } }
  | { type: 'migration'; id: string; value: { bookId: string; localStorageV1: true; completedAt: number } };

class MasarTextbookDatabase extends Dexie {
  manifests!: Table<BookManifest, string>;
  chapters!: Table<BookChapterContent, [string, string]>;
  assets!: Table<TextbookAsset, [string, string]>;
  searchIndex!: Table<SearchIndexRecord, string>;
  userData!: Table<UserDataRecord, [string, string]>;

  constructor() {
    super('masar-textbooks');
    this.version(1).stores({
      manifests: '&id, academicYear, *tracks',
      chapters: '[bookId+chapterId], bookId, version',
      assets: '[bookId+assetId], bookId',
      searchIndex: '&bookId, version',
      userData: '[type+id], type, id',
    });
  }
}

export const textbookDb = new MasarTextbookDatabase();

export async function saveBookManifest(manifest: BookManifest): Promise<void> {
  await textbookDb.manifests.put(manifest);
}

export async function getBookManifest(bookId: string): Promise<BookManifest | undefined> {
  return textbookDb.manifests.get(bookId);
}

export async function listBookManifests(): Promise<BookManifest[]> {
  const manifests = await textbookDb.manifests.toArray();
  return manifests.sort((a, b) => a.title.localeCompare(b.title, 'ar'));
}

export async function saveBookChapter(chapter: BookChapterContent): Promise<void> {
  await textbookDb.chapters.put(chapter);
}

export async function getBookChapter(bookId: string, chapterId: string): Promise<BookChapterContent | undefined> {
  return textbookDb.chapters.get([bookId, chapterId]);
}

export async function listBookChapters(bookId: string): Promise<BookChapterContent[]> {
  return textbookDb.chapters.where('bookId').equals(bookId).toArray();
}

export async function getBookAsset(bookId: string, assetId: string): Promise<TextbookAsset | undefined> {
  return textbookDb.assets.get([bookId, assetId]);
}

export async function saveBookAsset(asset: TextbookAsset): Promise<void> {
  await textbookDb.assets.put(asset);
}

export async function hasLegacyReaderMigrationCompleted(bookId: string): Promise<boolean> {
  const record = await textbookDb.userData.get(['migration', bookId]);
  return record?.type === 'migration' && record.value.localStorageV1 === true;
}

export async function markLegacyReaderMigrationCompleted(bookId: string): Promise<void> {
  await textbookDb.userData.put({
    type: 'migration',
    id: bookId,
    value: { bookId, localStorageV1: true, completedAt: Date.now() },
  });
}

export async function saveReadingProgress(progress: ReadingProgress): Promise<void> {
  await textbookDb.userData.put({ type: 'progress', id: progress.bookId, value: progress });
}

export async function getReadingProgress(bookId: string): Promise<ReadingProgress | undefined> {
  const record = await textbookDb.userData.get(['progress', bookId]);
  return record?.type === 'progress' ? record.value : undefined;
}

export async function saveBookmark(bookmark: TextbookBookmark): Promise<void> {
  await textbookDb.userData.put({ type: 'bookmark', id: bookmark.id, value: bookmark });
}

export async function deleteBookmark(bookmarkId: string): Promise<void> {
  await textbookDb.userData.delete(['bookmark', bookmarkId]);
}

export async function listBookmarks(bookId: string): Promise<TextbookBookmark[]> {
  const records = await textbookDb.userData.where('type').equals('bookmark').toArray();
  return records.flatMap((record) =>
    record.type === 'bookmark' && record.value.bookId === bookId ? [record.value] : [],
  );
}

export async function saveHighlightOrNote(note: TextHighlightAndNote): Promise<void> {
  await textbookDb.userData.put({ type: 'note', id: note.id, value: note });
}

export async function listBookNotes(bookId: string): Promise<TextHighlightAndNote[]> {
  const records = await textbookDb.userData.where('type').equals('note').toArray();
  return records.flatMap((record) =>
    record.type === 'note' && record.value.bookId === bookId ? [record.value] : [],
  );
}

export async function saveSearchIndex(record: SearchIndexRecord): Promise<void> {
  await textbookDb.searchIndex.put(record);
}

export async function getSearchIndex(bookId: string): Promise<SearchIndexRecord | undefined> {
  return textbookDb.searchIndex.get(bookId);
}

export async function getTextbookStorageUsage(bookId?: string): Promise<number> {
  const [manifests, chapters, assets] = await Promise.all([
    bookId ? textbookDb.manifests.where('id').equals(bookId).toArray() : textbookDb.manifests.toArray(),
    bookId ? textbookDb.chapters.where('bookId').equals(bookId).toArray() : textbookDb.chapters.toArray(),
    bookId ? textbookDb.assets.where('bookId').equals(bookId).toArray() : textbookDb.assets.toArray(),
  ]);
  const encoder = new TextEncoder();
  let bytes = encoder.encode(JSON.stringify(manifests)).byteLength +
    encoder.encode(JSON.stringify(chapters)).byteLength;
  for (const asset of assets) bytes += asset.blob.size;
  return bytes;
}

/**
 * Removes cached book content only. Student notes, bookmarks and progress are
 * intentionally stored separately and are never deleted by this operation.
 */
export async function removeDownloadedBookContent(bookId: string): Promise<void> {
  await textbookDb.transaction('rw', textbookDb.manifests, textbookDb.chapters,
    textbookDb.assets, textbookDb.searchIndex, async () => {
      await Promise.all([
        textbookDb.manifests.delete(bookId),
        textbookDb.chapters.where('bookId').equals(bookId).delete(),
        textbookDb.assets.where('bookId').equals(bookId).delete(),
        textbookDb.searchIndex.delete(bookId),
      ]);
    });
}

/** Browser quota information is advisory; it may be unavailable in WebViews. */
export async function getBrowserStorageEstimate(): Promise<{ usage?: number; quota?: number }> {
  try {
    if (!navigator.storage?.estimate) return {};
    const estimate = await navigator.storage.estimate();
    return { usage: estimate.usage, quota: estimate.quota };
  } catch {
    return {};
  }
}
