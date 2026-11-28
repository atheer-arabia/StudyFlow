export type TextbookBranch = 'literary' | 'scientific' | 'both';

export interface TextbookBlock {
  type: 'paragraph' | 'heading' | 'list';
  text?: string;
  items?: string[];
}

export interface TextbookPage {
  title: string;
  blocks: TextbookBlock[];
}

export interface TextbookLesson {
  id: string;
  title: string;
  pages: TextbookPage[];
}

export interface TextbookChapter {
  id: string;
  title: string;
  lessons: TextbookLesson[];
}

/**
 * محتوى الكتب بصيغة داخلية منظمة، وليس ملفات PDF.
 * لا يضاف أي كتاب إلى هذه القائمة إلا بعد توثيق اعتماده ومصدره.
 */
export interface InAppTextbook {
  id: string;
  title: string;
  subject: string;
  branch: TextbookBranch;
  approvalYear: '2026–2027';
  printYear: string;
  sourceUrl: string;
  verificationNote: string;
  chapters: TextbookChapter[];
}

/** تبقى فارغة إلى أن تُستكمل مراجعة كل كتاب ومحتواه. */
export const VERIFIED_TEXTBOOKS: InAppTextbook[] = [];
