import { useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Award, BarChart3, BookOpen, Bot, Calculator, CalendarClock, CalendarCheck, GraduationCap, AudioLines,
  FileBarChart, FileText, GitBranch, Layers, ListChecks, Repeat, Info, Target,
  Settings as SettingsIcon, Timer as TimerIcon, CircleHelp, Youtube,
} from 'lucide-react';
import { PageTitle } from '../components/ui';

type Item = { href: string; label: string; Icon: LucideIcon; tone: string };

const GROUPS: { title: string; description: string; items: Item[] }[] = [
  {
    title: 'منظومة التعلّم الذكي',
    description: 'ابدأ من صورة أو سؤال، تعلّم مع دليل، ثم حوّل ما فهمته إلى بطاقات واختبارات للمراجعة.',
    items: [
      { href: '#/scanner', label: 'حل المسائل والتعرّف على الدروس بالتصوير', Icon: FileText, tone: 'blue' },
      { href: '#/assistant', label: 'دليل — المعلّم الذكي', Icon: Bot, tone: 'violet' },
      { href: '#/cards', label: 'مولّد البطاقات التعليمية', Icon: Layers, tone: 'indigo' },
      { href: '#/quiz', label: 'اختبر فهمي', Icon: ListChecks, tone: 'emerald' },
      { href: '#/mastery', label: 'خريطة إتقان الدروس', Icon: Target, tone: 'teal' },
    ],
  },

  {
    title: 'الإرشاد الجامعي',
    description: 'اكتشف الجامعات والمعاهد السورية وابحث عن دليل القبول والتخصصات.',
    items: [
      { href: '#/university-guide', label: 'المرشد الجامعي السوري', Icon: GraduationCap, tone: 'blue' },
    ],
  },
  {
    title: 'أدوات الدراسة الذكية',
    description: 'حوّل صفحات الكتب إلى نصوص قابلة للتحرير، واستمع إلى الدروس بصوت عربي.',
    items: [
      { href: '#/listen-lessons', label: 'الاستماع إلى الدروس', Icon: AudioLines, tone: 'teal' },
    ],
  },
  {
    title: 'طلاب الجامعة',
    description: 'مساحة مستقلة للمقررات والمحاضرات والتكليفات والامتحانات والمسار المهني.',
    items: [
      { href: '#/university', label: 'مساحة طلاب الجامعة', Icon: GraduationCap, tone: 'blue' },
      { href: '#/medical', label: 'MASAR MEDICAL — الكليات الطبية', Icon: GraduationCap, tone: 'cyan' },
    ],
  },
  {
    title: 'التعلم وتنظيم الدراسة',
    description: 'خطط دراستك، تابع المنهاج، وراجع دروسك.',
    items: [
      { href: '#/plan', label: 'المخطط الدراسي التلقائي', Icon: CalendarClock, tone: 'cyan' },
      { href: '#/curriculum', label: 'خطة إنهاء المنهاج', Icon: CalendarCheck, tone: 'cyan' },
      { href: '#/library', label: 'مكتبة الكتب', Icon: BookOpen, tone: 'blue' },
      { href: '#/mindmap', label: 'الخرائط الذهنية التفاعلية', Icon: GitBranch, tone: 'violet' },
      { href: '#/review', label: 'المراجعة الذكية', Icon: Repeat, tone: 'teal' },
      { href: '#/pronunciation', label: 'مدرّب مخارج الحروف', Icon: AudioLines, tone: 'teal' },
    ],
  },
  {
    title: 'التعلم المرئي',
    description: 'شاهد الدروس على YouTube وحلّل محتواها مع دليل.',
    items: [
      { href: '#/youtube', label: 'فيديوهات YouTube', Icon: Youtube, tone: 'rose' },
    ],
  },
  {
    title: 'الاختبارات والامتحانات',
    description: 'تدرّب، اختبر مستواك، واستعد للامتحان.',
    items: [
      { href: '#/exams', label: 'الامتحانات', Icon: CalendarClock, tone: 'amber' },
      { href: '#/quiz', label: 'بنك الأسئلة والاختبارات', Icon: ListChecks, tone: 'emerald' },
      { href: '#/simulator', label: 'محاكي الامتحان', Icon: TimerIcon, tone: 'orange' },
      { href: '#/calc', label: 'حاسبة العلامات', Icon: Calculator, tone: 'sky' },
    ],
  },
  {
    title: 'متابعة التقدم',
    description: 'راجع إنجازاتك واطّلع على تقاريرك.',
    items: [
      { href: '#/achievements', label: 'الإنجازات', Icon: Award, tone: 'yellow' },
      { href: '#/reports', label: 'تقارير الدراسة', Icon: FileBarChart, tone: 'purple' },
      { href: '#/stats', label: 'الإحصاءات', Icon: BarChart3, tone: 'rose' },
    ],
  },
  {
    title: 'المساعدة والتطبيق',
    description: 'المساعد الذكي والإعدادات ومعلومات التطبيق.',
    items: [
      { href: '#/settings', label: 'الإعدادات', Icon: SettingsIcon, tone: 'slate' },
      { href: '#/help', label: 'شرح أزرار التطبيق', Icon: CircleHelp, tone: 'cyan' },
      { href: '#/about', label: 'عن المنصة (MASAR)', Icon: Info, tone: 'blue' },
    ],
  },
];

function normalizeFeatureSearch(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('ar').replace(/[\\u064B-\\u065F\\u0670\\u0640]/g, '').trim();
}

export default function More() {
  const [query, setQuery] = useState('');
  const filteredGroups = useMemo(() => {
    const term = normalizeFeatureSearch(query);
    if (!term) return GROUPS;
    return GROUPS.map((group) => {
      const groupMatches = normalizeFeatureSearch(group.title).includes(term);
      return {
        ...group,
        items: groupMatches ? group.items : group.items.filter((item) => normalizeFeatureSearch(item.label + ' ' + group.description).includes(term)),
      };
    }).filter((group) => group.items.length > 0);
  }, [query]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle title="كل الميزات" subtitle="جميع أدوات MASAR متاحة هنا، مرتبة حسب الاستخدام." />
      <label className="card flex items-center gap-3 !p-3" aria-label="ابحث في الميزات">
        <span className="text-muted" aria-hidden="true">⌕</span>
        <input className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none focus:ring-0" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث عن أداة أو ميزة..." />
        {query && <button type="button" className="btn btn-ghost !min-h-9 !px-3 !py-1 text-xs" onClick={() => setQuery("")}>مسح</button>}
      </label>
      {filteredGroups.length === 0 ? <div className="card py-10 text-center text-sm text-muted">لا توجد ميزة مطابقة لعبارة البحث.</div> : filteredGroups.map((group) => (
        <section key={group.title} className="space-y-3">
          <div>
            <h2 className="font-bold">{group.title}</h2>
            <p className="mt-1 text-xs text-muted">{group.description}</p>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {group.items.map(({ href, label, Icon, tone }) => (
              <li key={href}>
                <a href={href} className="card group flex min-h-[4.6rem] items-center gap-3 !p-3.5 transition hover:-translate-y-0.5 hover:border-accent">
                  <span className={`feature-icon feature-icon-${tone}`} aria-hidden="true"><Icon size={21} /></span>
                  <span className="min-w-0 flex-1 font-semibold">{label}</span>
                  <span className="text-muted opacity-0 transition group-hover:translate-x-[-2px] group-hover:opacity-100" aria-hidden="true">←</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
