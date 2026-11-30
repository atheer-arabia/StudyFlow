/**
 * نموذج المحتوى الرسمي لمكتبة مسار.
 * بيانات الفهرس خفيفة؛ محتوى الفصول والوسائط وبيانات الطالب مخزنة منفصلة.
 */

export type TextbookTrack = 'literary' | 'scientific';
/** توافق مرحلي مع الكتب القديمة قبل اكتمال ترحيلها. */
export type TextbookBranch = TextbookTrack | 'both';

export interface BookTocLesson {
  id: string;
  title: string;
  startPage: number;
  endPage: number;
}
export interface BookTocChapter {
  id: string;
  title: string;
  startPage: number;
  endPage: number;
  lessons: BookTocLesson[];
}
export interface BookManifest {
  id: string;
  title: string;
  subject: string;
  tracks: TextbookTrack[];
  academicYear: string;
  part?: string;
  version: number;
  contentHash: string;
  totalPages: number;
  estimatedSizeKB: number;
  sourceUrl: string;
  printYear?: string;
  verificationNote: string;
  verifiedAt?: string;
  toc: BookTocChapter[];
}

export type TextbookBlockType =
  | 'heading' | 'paragraph' | 'list' | 'definition' | 'callout'
  | 'poem' | 'verse' | 'table' | 'formula' | 'image';

export interface TextbookBlock {
  type: TextbookBlockType;
  text?: string;
  level?: 1 | 2 | 3 | 4;
  highlight?: string[];
  items?: string[];
  ordered?: boolean;
  label?: string;
  tone?: 'note' | 'important' | 'conclusion' | 'warning';
  صدر?: string;
  عجز?: string;
  headers?: string[];
  rows?: string[][];
  caption?: string;
  latex?: string;
  assetId?: string;
  alt?: string;
  description?: string;
}

export interface TextbookPage {
  /** رقم الصفحة المطابق للنسخة الورقية، لا ترتيب المصفوفة. */
  pageNumber?: number;
  title: string;
  blocks: TextbookBlock[];
}
export interface TextbookLesson {
  id: string;
  title: string;
  startPage?: number;
  endPage?: number;
  pages: TextbookPage[];
}
export interface TextbookChapter {
  id: string;
  title: string;
  startPage?: number;
  endPage?: number;
  lessons: TextbookLesson[];
}
export interface BookChapterContent {
  bookId: string;
  chapterId: string;
  version: number;
  lessons: TextbookLesson[];
}
export interface TextbookAsset {
  bookId: string;
  assetId: string;
  mimeType: string;
  blob: Blob;
  alt: string;
  caption?: string;
}

export interface ReadingProgress {
  bookId: string;
  chapterId: string;
  lessonId: string;
  pageNumber: number;
  scrollOffset: number;
  updatedAt: number;
}
export interface TextbookBookmark {
  id: string;
  bookId: string;
  chapterId: string;
  lessonId: string;
  pageNumber: number;
  label: string;
  createdAt: number;
}
export interface TextHighlightAndNote {
  id: string;
  bookId: string;
  chapterId: string;
  lessonId: string;
  pageNumber: number;
  selectedText: string;
  color: string;
  note: string;
  createdAt: number;
}
export interface UserStudyState {
  readingProgress: ReadingProgress[];
  completedLessons: Array<{ bookId: string; lessonId: string; completedAt: number }>;
  bookmarks: TextbookBookmark[];
  highlightsAndNotes: TextHighlightAndNote[];
}

/** توافق مع القارئ الحالي إلى حين ترحيل كل الشاشات إلى BookManifest. */
export interface InAppTextbook {
  id: string;
  title: string;
  subject: string;
  branch: TextbookBranch;
  approvalYear: '2026–2027';
  printYear: string;
  sourceUrl: string;
  verificationNote: string;
  /** Content version used to invalidate the persisted inverted search index. */
  contentVersion?: number;
  chapters: TextbookChapter[];
}

/** لا تُدرج كتباً قبل التحقق من النسخة الرسمية ومطابقة المحتوى. */
export const VERIFIED_TEXTBOOKS: InAppTextbook[] = [];
