import { describe, expect, it } from 'vitest';
import type { Attempt, Flashcard, Lesson, Question, Subject } from '../db';
import { buildMasteryOverview } from './mastery';

const subjects: Subject[] = [
  { id: 1, name: 'الرياضيات', color: '#2563eb' },
  { id: 2, name: 'العربية', color: '#16a34a' },
];
const questions: Question[] = [
  { id: 1, subjectId: 1, text: 'س1', options: ['أ', 'ب'], answerIndex: 0, unit: 'المعادلات' },
  { id: 2, subjectId: 1, text: 'س2', options: ['أ', 'ب'], answerIndex: 0, unit: 'المعادلات' },
  { id: 3, subjectId: 1, text: 'س3', options: ['أ', 'ب'], answerIndex: 0, unit: 'المعادلات' },
];
const attempts: Attempt[] = [
  { id: 1, questionId: 1, subjectId: 1, correct: false, at: 1, dateKey: '2026-11-30' },
  { id: 2, questionId: 2, subjectId: 1, correct: false, at: 2, dateKey: '2026-11-30' },
  { id: 3, questionId: 3, subjectId: 1, correct: true, at: 3, dateKey: '2026-11-30' },
];
const lessons: Lesson[] = [
  { id: 1, subjectId: 1, unit: 'المعادلات', title: 'درس 1', done: true, doneAt: '2026-11-30', step: 1, nextReview: null },
  { id: 2, subjectId: 1, unit: 'المعادلات', title: 'درس 2', done: false, doneAt: null, step: 0, nextReview: null },
];
const cards: Flashcard[] = [
  { id: 1, subjectId: 1, category: 'rule', front: 'قانون', back: 'شرح', step: 0, due: '2026-11-29', reps: 1 },
  { id: 2, subjectId: 1, category: 'definition', front: 'تعريف', back: 'شرح', step: 0, due: '2026-12-02', reps: 0 },
];

describe('buildMasteryOverview', () => {
  it('identifies a weak topic using distinct questions and counts due cards', () => {
    const result = buildMasteryOverview({ subjects, attempts, questions, lessons, cards, today: '2026-11-30' });
    expect(result.weakTopics).toHaveLength(1);
    expect(result.weakTopics[0]).toMatchObject({ unit: 'المعادلات', total: 3, accuracy: 33 });
    expect(result.cardsDue).toBe(1);
    expect(result.subjects[0]).toMatchObject({ subjectId: 1, accuracy: 33, questionsAnswered: 3, attempts: 3, status: 'needs-review', lessonProgress: 50 });
  });

  it('does not count repeated attempts at one question as three independent questions', () => {
    const repeated: Attempt[] = [
      { id: 1, questionId: 1, subjectId: 1, correct: false, at: 1, dateKey: '2026-11-30' },
      { id: 2, questionId: 1, subjectId: 1, correct: false, at: 2, dateKey: '2026-11-30' },
      { id: 3, questionId: 1, subjectId: 1, correct: false, at: 3, dateKey: '2026-11-30' },
    ];
    const result = buildMasteryOverview({ subjects: [subjects[0]], attempts: repeated, questions, lessons: [], cards: [], today: '2026-11-30' });
    expect(result.weakTopics).toHaveLength(0);
    expect(result.subjects[0]).toMatchObject({ attempts: 3, questionsAnswered: 1, accuracy: null, status: 'insufficient' });
  });

  it('uses the latest result for a repeated question', () => {
    const repeated: Attempt[] = [
      ...attempts,
      { id: 4, questionId: 1, subjectId: 1, correct: true, at: 4, dateKey: '2026-11-30' },
    ];
    const result = buildMasteryOverview({ subjects: [subjects[0]], attempts: repeated, questions, lessons, cards: [], today: '2026-11-30' });
    expect(result.subjects[0]).toMatchObject({ attempts: 4, questionsAnswered: 3, correct: 2, accuracy: 67 });
  });

  it('does not claim mastery when there is not enough quiz data', () => {
    const result = buildMasteryOverview({ subjects, attempts: [], questions, lessons: [], cards: [], today: '2026-11-30' });
    expect(result.weakTopics).toHaveLength(0);
    expect(result.subjects.every((subject) => subject.status === 'insufficient')).toBe(true);
  });

  it('does not label a strong subject as mastered when lesson completion is low', () => {
    const strongAttempts = [...attempts, ...attempts].map((attempt, index) => ({ ...attempt, id: index + 1, correct: true }));
    const result = buildMasteryOverview({ subjects: [subjects[0]], attempts: strongAttempts, questions, lessons, cards: [], today: '2026-11-30' });
    expect(result.subjects[0].status).toBe('progressing');
  });
});
