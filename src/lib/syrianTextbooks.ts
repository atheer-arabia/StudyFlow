import type { Branch } from '../db';

export type SyrianTextbook = {
  id: string;
  branch: Branch;
  subject: string;
  title: string;
  url: string;
  schoolYear: string;
  source: string;
};

// روابط منشورة لكتب الثالث الثانوي السوري للعام 2026–2027.
// روابط التحميل تمر عبر صفحة أفدني، وقد تفتح صفحة وسيطة قبل ملف PDF.
export const SYRIAN_TEXTBOOKS: SyrianTextbook[] = [
  { id: 'sci-biology', branch: 'scientific', subject: 'علم الأحياء والأرض', title: 'كتاب علم الأحياء والأرض – العلمي', url: 'https://afdne.com/sy/ShosRNr8xF8q', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-math', branch: 'scientific', subject: 'الرياضيات', title: 'كتاب الرياضيات – العلمي', url: 'https://afdne.com/sy/ShoVcb8XY5HL', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-national', branch: 'scientific', subject: 'التربية الوطنية', title: 'كتاب التربية الوطنية – العلمي', url: 'https://afdne.com/sy/ShoFXqE7pov9', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-islamic', branch: 'scientific', subject: 'التربية الدينية الإسلامية', title: 'كتاب التربية الدينية الإسلامية – العلمي', url: 'https://afdne.com/sy/Shoo9Dm0QRPn', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-christian', branch: 'scientific', subject: 'التربية الدينية المسيحية', title: 'كتاب التربية الدينية المسيحية – العلمي', url: 'https://afdne.com/sy/ShoryvGR3FhV', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-arabic', branch: 'scientific', subject: 'اللغة العربية', title: 'كتاب اللغة العربية وآدابها – العلمي', url: 'https://afdne.com/sy/ShonklCPx5PG', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-physics', branch: 'scientific', subject: 'الفيزياء', title: 'كتاب الفيزياء – العلمي', url: 'https://afdne.com/sy/ShoTSZPJSdIk', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-english', branch: 'scientific', subject: 'اللغة الإنكليزية', title: 'كتاب اللغة الإنكليزية – العلمي', url: 'https://afdne.com/sy/SholZESwjGAa', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-french', branch: 'scientific', subject: 'اللغة الفرنسية', title: 'كتاب اللغة الفرنسية – العلمي', url: 'https://afdne.com/sy/ShoquXdbMPg7', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-chemistry', branch: 'scientific', subject: 'الكيمياء', title: 'كتاب الكيمياء – العلمي', url: 'https://afdne.com/sy/Sho5cgAG11P3', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'sci-russian', branch: 'scientific', subject: 'اللغة الروسية', title: 'كتاب اللغة الروسية – العلمي', url: 'https://afdne.com/sy/Show4mktUnrJ', schoolYear: '2026–2027', source: 'أفدني' },

  { id: 'lit-arabic', branch: 'literary', subject: 'اللغة العربية', title: 'كتاب اللغة العربية وآدابها – الأدبي', url: 'https://afdne.com/sy/ShoOmsXprpqZ', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-philosophy-1', branch: 'literary', subject: 'الفلسفة والعلوم الإنسانية', title: 'الفلسفة والعلوم الإنسانية – الفصل الأول', url: 'https://afdne.com/sy/ShoyeFo8GRJU', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-philosophy-2', branch: 'literary', subject: 'الفلسفة والعلوم الإنسانية', title: 'الفلسفة والعلوم الإنسانية – الفصل الثاني', url: 'https://afdne.com/sy/ShoSergoIqeP', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-geography', branch: 'literary', subject: 'الجغرافيا', title: 'كتاب الجغرافيا – الأدبي', url: 'https://afdne.com/sy/ShopsHWpoXN7', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-history', branch: 'literary', subject: 'التاريخ', title: 'كتاب التاريخ – الأدبي', url: 'https://afdne.com/sy/ShoDPUO3zJ1n', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-national', branch: 'literary', subject: 'التربية الوطنية', title: 'كتاب التربية الوطنية – الأدبي', url: 'https://afdne.com/sy/ShoFXqE7pov9', schoolYear: 'طبعة سابقة – تحقّق من اعتمادها', source: 'أفدني' },
  { id: 'lit-christian', branch: 'literary', subject: 'التربية الدينية المسيحية', title: 'كتاب التربية الدينية المسيحية – الأدبي', url: 'https://afdne.com/sy/ShoryvGR3FhV', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-islamic', branch: 'literary', subject: 'التربية الدينية الإسلامية', title: 'كتاب التربية الدينية الإسلامية – الأدبي', url: 'https://afdne.com/sy/Shoo9Dm0QRPn', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-english', branch: 'literary', subject: 'اللغة الإنكليزية', title: 'كتاب اللغة الإنكليزية – الأدبي', url: 'https://afdne.com/sy/ShojmRLUe4rF', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-french', branch: 'literary', subject: 'اللغة الفرنسية', title: 'كتاب اللغة الفرنسية – الأدبي', url: 'https://afdne.com/sy/ShoquXdbMPg7', schoolYear: '2026–2027', source: 'أفدني' },
  { id: 'lit-russian', branch: 'literary', subject: 'اللغة الروسية', title: 'كتاب اللغة الروسية – الأدبي', url: 'https://afdne.com/sy/ShoEhEEE0azT', schoolYear: '2026–2027', source: 'أفدني' },
];
