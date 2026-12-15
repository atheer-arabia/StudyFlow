import { ArrowLeft, BookOpen, BrainCircuit, GraduationCap } from 'lucide-react';
import PageTitle from '../components/PageTitle';

export default function About() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageTitle title="عن مسار" subtitle="مسار النهضة — منصة تعليمية ضمن منظومة أثير التقنية." />
      <section className="relative overflow-hidden rounded-3xl border border-line bg-card p-6 text-center shadow-xl sm:p-9">
        <img src="/icon.svg" alt="شعار مسار" className="mx-auto h-16 w-16" />
        <p className="mt-5 text-3xl font-black tracking-[0.12em]" dir="ltr">MASAR</p>
        <h2 className="mt-2 text-xl font-bold">مسار النهضة</h2>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-muted">
          مساحة تعليمية تجمع تنظيم الدراسة، وإدارة الوقت، والتدريب، والمراجعة، وقياس التقدم في تجربة عربية واحدة.
        </p>
        <p className="mt-5 text-xs font-bold tracking-[0.2em] text-accent" dir="ltr">A PRODUCT BY ATHEER</p>
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-line bg-card p-5">
          <BookOpen className="text-accent" size={25} />
          <h3 className="mt-3 font-bold">التعلّم</h3>
          <p className="mt-2 text-sm leading-6 text-muted">أدوات للكتب والأسئلة والاختبارات والمراجعة.</p>
        </article>
        <article className="rounded-2xl border border-line bg-card p-5">
          <GraduationCap className="text-accent" size={25} />
          <h3 className="mt-3 font-bold">تنظيم الدراسة</h3>
          <p className="mt-2 text-sm leading-6 text-muted">خطة يومية ومؤقت وترتيب للمهام والامتحانات.</p>
        </article>
        <article className="rounded-2xl border border-line bg-card p-5">
          <BrainCircuit className="text-accent" size={25} />
          <h3 className="mt-3 font-bold">دليل الذكي</h3>
          <p className="mt-2 text-sm leading-6 text-muted">مساعد تعليمي يساند الطالب في الفهم والتدريب.</p>
        </article>
      </section>
      <a href="#/home" className="inline-flex items-center gap-2 text-sm font-bold text-accent">
        العودة إلى الرئيسية <ArrowLeft size={17} />
      </a>
    </div>
  );
}
