import Dexie, { type EntityTable } from 'dexie';

export type Branch = 'scientific' | 'literary';
export type Grade = 10 | 11 | 12;

export interface Subject {
  id: number;
  name: string;
  color: string;
}

export interface Task {
  id: number;
  title: string;
  subjectId: number | null;
  /** YYYY-MM-DD */
  date: string;
  minutes: number;
  done: boolean;
}

export interface StudySession {
  id: number;
  subjectId: number | null;
  startedAt: number;
  minutes: number;
  dateKey: string;
}

export interface Exam {
  id: number;
  title: string;
  subjectId: number | null;
  /** YYYY-MM-DD */
  date: string;
}

export interface Question {
  id: number;
  subjectId: number;
  text: string;
  options: string[];
  answerIndex: number;
  explanation?: string;
  /** اسم الوحدة (اختياري) */
  unit?: string;
  /** سنة الدورة (اختياري) */
  year?: number;
  /** اسم الدورة: الأولى / الثانية / التكميلية… (اختياري) */
  session?: string;
}

export interface Attempt {
  id: number;
  questionId: number;
  subjectId: number;
  correct: boolean;
  at: number;
  dateKey: string;
}

export interface Settings {
  key: 'app';
  theme: 'dark' | 'light';
  dailyGoalMin: number;
  focusMin: number;
  shortMin: number;
  longMin: number;
  sound: boolean;
  /** نوع صوت التنبيه (الافتراضي: كلاسيكي) */
  /** منبهات الدراسة اليومية */
  alarms?: import('./lib/alarm').Alarm[];
  /** حالة المؤقت المحفوظة لاستعادته بعد إغلاق التطبيق أو إعادة تشغيل الجهاز. */
  timerSnapshot?: {
    mode: 'focus' | 'short' | 'long';
    running: boolean;
    endAt: number | null;
    remainingMs: number;
    subjectId: number | null;
    cycles: number;
  };
  soundKind?: 'classic' | 'bell' | 'chime' | 'marimba' | 'digital' | 'zen' | 'harp';
  /** تفضيلات الصوت البشري */
  voiceGender?: 'any' | 'female' | 'male';
  voiceStyle?: 'soft' | 'strong' | 'energetic';
  /** سرعة قراءة المساعد الصوتي */
  voiceRate?: 1 | 1.25 | 1.5;
  /** فرع البكالوريا المختار */
  branch: Branch | null;
  grade: Grade | null;
  profileConfirmed?: boolean;
  /** فواصل المراجعة المتدرجة بالأيام */
  reviewIntervals: number[];
  /** النسبة المئوية المستهدفة في حاسبة العلامات */
  targetPct: number;
  /** وقت آخر نسخة احتياطية نزّلتها (لتذكيرك أسبوعياً) */
  lastBackup?: number;
}

/** كتاب مدرسي (البيانات الوصفية فقط؛ الملف في bookFiles) */
export interface Book {
  id: number;
  subjectId: number | null;
  title: string;
  unit: string;
  lesson: string;
  fileName: string;
  size: number;
  addedAt: number;
}

export interface BookFile {
  bookId: number;
  blob: Blob;
}

/** درس ضمن خطة إنهاء المنهاج */
export interface Lesson {
  id: number;
  subjectId: number;
  unit: string;
  title: string;
  done: boolean;
  /** تاريخ الإنجاز YYYY-MM-DD */
  doneAt: string | null;
  /** عدد المراحل المنجزة من سلّم المراجعة */
  step: number;
  /** موعد المراجعة القادمة، أو null إن اكتمل السلّم أو لم يُنجز الدرس */
  nextReview: string | null;
}

export type CardCategory = 'definition' | 'date' | 'term' | 'rule';

export interface Flashcard {
  id: number;
  subjectId: number | null;
  category: CardCategory;
  front: string;
  back: string;
  step: number;
  /** YYYY-MM-DD */
  due: string;
  /** مرات المراجعة الكلية */
  reps: number;
}

/** علامة مادة في حاسبة العلامات */
export interface Mark {
  subjectId: number;
  mark: number | null;
  max: number;
}

/** نتيجة اختبار أو امتحان تجريبي */
export interface ExamResult {
  id: number;
  kind: 'quiz' | 'simulator' | 'daily';
  subjectId: number | null;
  score: number;
  total: number;
  at: number;
  dateKey: string;
  seconds: number;
}

/** نص كتاب PDF مستخرج (ذاكرة مؤقتة محلية حتى لا يُعاد استخراجه). لا يدخل في النسخ الاحتياطي. */
export interface BookText {
  key: string;
  name: string;
  pages: string[];
  at: number;
}

/** ذاكرة مؤقتة محلية لتفريغ فيديوهات الدراسة وملخصاتها. */
export interface VideoStudyCache {
  videoId: string;
  transcript: string;
  summary: string;
  updatedAt: number;
}

/** سجل محادثة المساعد (محلي فقط، لا يدخل في النسخ الاحتياطي) */
export interface ChatLog {
  key: 'main';
  messages: { role: 'user' | 'assistant'; content: string }[];
  at: number;
}

/** بطاقة تعليمية طبية مستقلة عن بطاقات المنهاج المدرسي. */
export interface MedicalSimulationResult {
  id?: number;
  caseTitle: string;
  college: string;
  year: string;
  subject: string;
  score: number;
  total: number;
  createdAt: number;
  completedAt: number;
}

export interface MedicalQuestion {
  id?: number;
  questionKey: string;
  college: string;
  year: string;
  subject: string;
  sourceName: string;
  vignette: string;
  stem: string;
  options: string[];
  answerIndex: number;
  explanations: string[];
  rationale: string;
  learningPoint: string;
  sourceQuote: string;
  createdAt: number;
  attempts: number;
  correctAttempts: number;
  lastAttemptAt: number | null;
}

/** تحليل محاضرة طبية محفوظ محلياً؛ لا يتضمن نص الملف الأصلي. */
export interface MedicalAnalysisRecord {
  id?: number;
  college: string;
  year: string;
  subject: string;
  sourceName: string;
  analysis: import('./lib/medicalAnalysis').MedicalAnalysisResult;
  createdAt: number;
}

export interface MedicalFlashcard {
  id?: number;
  /** مفتاح ثابت يمنع إنشاء البطاقة نفسها مرتين من المصدر نفسه. */
  cardKey: string;
  college: string;
  year: string;
  subject: string;
  sourceName: string;
  category: 'term' | 'high_yield';
  front: string;
  back: string;
  createdAt: number;
  dueAt: number;
  intervalDays: number;
  reps: number;
  lastReviewedAt: number | null;
  lastRating?: 'again' | 'hard' | 'good' | 'easy';
}

class StudyDB extends Dexie {
  subjects!: EntityTable<Subject, 'id'>;
  tasks!: EntityTable<Task, 'id'>;
  sessions!: EntityTable<StudySession, 'id'>;
  exams!: EntityTable<Exam, 'id'>;
  questions!: EntityTable<Question, 'id'>;
  attempts!: EntityTable<Attempt, 'id'>;
  settings!: EntityTable<Settings, 'key'>;
  books!: EntityTable<Book, 'id'>;
  bookFiles!: EntityTable<BookFile, 'bookId'>;
  lessons!: EntityTable<Lesson, 'id'>;
  cards!: EntityTable<Flashcard, 'id'>;
  marks!: EntityTable<Mark, 'subjectId'>;
  results!: EntityTable<ExamResult, 'id'>;
  bookTexts!: EntityTable<BookText, 'key'>;
  chatLogs!: EntityTable<ChatLog, 'key'>;
  videoStudy!: EntityTable<VideoStudyCache, 'videoId'>;
  medicalCards!: EntityTable<MedicalFlashcard, 'id'>;
  medicalQuestions!: EntityTable<MedicalQuestion, 'id'>;
  medicalSimulations!: EntityTable<MedicalSimulationResult, 'id'>;
  medicalAnalyses!: EntityTable<MedicalAnalysisRecord, 'id'>;

  constructor() {
    super('studyflow');
    this.version(1).stores({
      subjects: '++id',
      tasks: '++id, date, subjectId',
      sessions: '++id, dateKey, subjectId',
      exams: '++id, date',
      questions: '++id, subjectId',
      attempts: '++id, subjectId, dateKey',
      settings: 'key',
    });
    // الإصدار 2: قسم البكالوريا (كتب، منهاج، بطاقات، علامات، نتائج)
    this.version(2).stores({
      books: '++id, subjectId',
      bookFiles: 'bookId',
      lessons: '++id, subjectId',
      cards: '++id, subjectId, due',
      marks: 'subjectId',
      results: '++id, dateKey, subjectId',
    });
    // الإصدار 3: نصوص الكتب المستخرجة (للاختبار من الكتاب دون إعادة القراءة)
    this.version(3).stores({
      bookTexts: 'key, at',
    });
    // الإصدار 4: سجل المحادثة
    this.version(4).stores({
      chatLogs: 'key',
    });
    // الإصدار 5: تخزين تفريغات الفيديو وملخصاتها محلياً لإعادة فتحها دون إعادة الالتقاط.
    this.version(5).stores({
      videoStudy: 'videoId, updatedAt',
    });
    // الإصدار 6: بطاقات طبية منفصلة مع جدولة مراجعة مستقلة.
    this.version(6).stores({
      medicalCards: '++id, &cardKey, dueAt, college, year, subject',
    });
    // الإصدار 7: بنك أسئلة طبية وسجل محاولات مستقل عن بنك البكالوريا.
    this.version(7).stores({
      medicalQuestions: '++id, &questionKey, college, year, subject, createdAt',
    });
    // الإصدار 8: سجل محاكاة الحالات السريرية مستقلاً عن نتائج اختبارات البكالوريا.
    this.version(8).stores({
      medicalSimulations: '++id, college, year, subject, completedAt',
    });
    // الإصدار 9: سجل اختياري لتحليلات المحاضرات، محلي فقط ومن دون تخزين نص المصدر.
    this.version(9).stores({
      medicalAnalyses: '++id, college, year, subject, createdAt',
    });
  }
}

export const db = new StudyDB();
