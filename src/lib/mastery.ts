import type { Attempt, Flashcard, Lesson, Question, Subject } from '../db';

export type MasteryStatus = 'insufficient' | 'needs-review' | 'progressing' | 'strong';

export interface TopicMastery {
  subjectId: number;
  subjectName: string;
  unit: string;
  total: number;
  correct: number;
  accuracy: number;
}

export interface SubjectMastery {
  subjectId: number;
  subjectName: string;
  color: string;
  attempts: number;
  questionsAnswered: number;
  correct: number;
  accuracy: number | null;
  lessonsTotal: number;
  lessonsDone: number;
  lessonProgress: number | null;
  cardsTotal: number;
  cardsDue: number;
  status: MasteryStatus;
}

export interface MasteryOverview {
  subjects: SubjectMastery[];
  weakTopics: TopicMastery[];
  attemptsTotal: number;
  correctTotal: number;
  cardsDue: number;
  lessonsDone: number;
  lessonsTotal: number;
}

/** Keep only the latest recorded result for each distinct question in a subject. */
function latestAttemptPerQuestion(attempts: readonly Attempt[]): Attempt[] {
  const latest = new Map<string, Attempt>();
  for (const attempt of attempts) {
    const key = `${attempt.subjectId}:${attempt.questionId}`;
    const previous = latest.get(key);
    if (!previous || attempt.at >= previous.at) latest.set(key, attempt);
  }
  return [...latest.values()];
}

export function buildMasteryOverview(input: {
  subjects: readonly Subject[];
  attempts: readonly Attempt[];
  questions: readonly Question[];
  lessons: readonly Lesson[];
  cards: readonly Flashcard[];
  today: string;
}): MasteryOverview {
  const { subjects, attempts, questions, lessons, cards, today } = input;
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const latestAttempts = latestAttemptPerQuestion(attempts);

  const summaries: SubjectMastery[] = subjects.map((subject) => {
    const subjectAttempts = attempts.filter((attempt) => attempt.subjectId === subject.id);
    const distinctAttempts = latestAttempts.filter((attempt) => attempt.subjectId === subject.id);
    const correct = distinctAttempts.filter((attempt) => attempt.correct).length;
    const subjectLessons = lessons.filter((lesson) => lesson.subjectId === subject.id);
    const lessonsDone = subjectLessons.filter((lesson) => lesson.done).length;
    const subjectCards = cards.filter((card) => card.subjectId === subject.id);
    const accuracy = distinctAttempts.length >= 3
      ? Math.round((correct / distinctAttempts.length) * 100)
      : null;
    const lessonProgress = subjectLessons.length
      ? Math.round((lessonsDone / subjectLessons.length) * 100)
      : null;
    const status: MasteryStatus = accuracy === null
      ? 'insufficient'
      : accuracy < 65
        ? 'needs-review'
        : accuracy >= 80 && (lessonProgress === null || lessonProgress >= 80)
          ? 'strong'
          : 'progressing';
    return {
      subjectId: subject.id,
      subjectName: subject.name,
      color: subject.color,
      attempts: subjectAttempts.length,
      questionsAnswered: distinctAttempts.length,
      correct,
      accuracy,
      lessonsTotal: subjectLessons.length,
      lessonsDone,
      lessonProgress,
      cardsTotal: subjectCards.length,
      cardsDue: subjectCards.filter((card) => card.due <= today).length,
      status,
    };
  });

  const topicMap = new Map<string, TopicMastery>();
  for (const attempt of latestAttempts) {
    const unit = questionById.get(attempt.questionId)?.unit?.trim();
    if (!unit) continue;
    const key = attempt.subjectId + ':' + unit;
    const subjectName = subjects.find((subject) => subject.id === attempt.subjectId)?.name ?? 'مادة غير معروفة';
    const current = topicMap.get(key) ?? {
      subjectId: attempt.subjectId,
      subjectName,
      unit,
      total: 0,
      correct: 0,
      accuracy: 0,
    };
    current.total += 1;
    if (attempt.correct) current.correct += 1;
    current.accuracy = Math.round((current.correct / current.total) * 100);
    topicMap.set(key, current);
  }

  const weakTopics = [...topicMap.values()]
    .filter((topic) => topic.total >= 3 && topic.accuracy < 65)
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);

  return {
    subjects: summaries.sort((a, b) => {
      const priority = (status: MasteryStatus) => status === 'needs-review' ? 0 : status === 'insufficient' ? 1 : status === 'progressing' ? 2 : 3;
      return priority(a.status) - priority(b.status) || (a.accuracy ?? -1) - (b.accuracy ?? -1);
    }),
    weakTopics,
    attemptsTotal: attempts.length,
    correctTotal: attempts.filter((attempt) => attempt.correct).length,
    cardsDue: cards.filter((card) => card.due <= today).length,
    lessonsDone: lessons.filter((lesson) => lesson.done).length,
    lessonsTotal: lessons.length,
  };
}
