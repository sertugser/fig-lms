import { describe, expect, it } from 'vitest';
import type { ActivitySummary, ForumPost } from './api';
import {
  activitiesBySection,
  activityBody,
  chooserTarget,
  clock,
  completionOptions,
  gradeText,
  newActivityForm,
  newQuestion,
  postTree,
  questionProblem,
  questionsBody,
} from './activity-view';

describe('chooser', () => {
  it('sends assignments to their own form and keeps the section', () => {
    expect(chooserTarget('CS101', 'ASSIGNMENT', 2)).toBe('/courses/CS101/assignments/new?section=2');
    expect(chooserTarget('CS101', 'QUIZ', 0)).toBe('/courses/CS101/activities/new?type=QUIZ&section=0');
  });

  it('offers the completion rules of each type', () => {
    expect(completionOptions('QUIZ')).toEqual(['NONE', 'SUBMIT', 'PASS']);
    expect(completionOptions('FORUM')).toEqual(['NONE', 'POST']);
    expect(completionOptions('URL')).toEqual(['NONE', 'VIEW']);
  });
});

describe('activityBody', () => {
  it('sends only the fields of the type', () => {
    const page = { ...newActivityForm('PAGE', 1), name: 'Rules', content: 'Be on time' };
    expect(activityBody(page)).toEqual({ type: 'PAGE', name: 'Rules', intro: '', section: 1, visible: true, completion: 'NONE', content: 'Be on time' });
    const url = { ...newActivityForm('URL', 0), name: 'Docs', url: ' https://example.com ' };
    expect(activityBody(url).url).toBe('https://example.com');
    expect(activityBody(url).content).toBeUndefined();
  });

  it('turns empty quiz limits into the backend’s "none"', () => {
    const body = activityBody({ ...newActivityForm('QUIZ', 0), name: 'Q' });
    expect(body.openAt).toBe(new Date(0).toISOString());
    expect(body.timeLimitMinutes).toBe(0);
    expect(body.gradePass).toBe(0);
    expect(body.gradeMax).toBe(10);
  });
});

describe('question editor', () => {
  it('finds what is missing before sending', () => {
    const q = newQuestion('MULTICHOICE');
    expect(questionProblem(q)).toBe('quizEdit.problem.text');
    q.text = '2 + 2?';
    expect(questionProblem(q)).toBe('quizEdit.problem.choices');
    q.choices[0].text = '4';
    q.choices[1].text = '5';
    expect(questionProblem(q)).toBeNull();
    q.choices[1].correct = true;
    expect(questionProblem(q)).toBe('quizEdit.problem.oneRight');
    const s = { ...newQuestion('SHORTANSWER'), text: 'Capital?' };
    expect(questionProblem(s)).toBe('quizEdit.problem.accepted');
    expect(questionProblem({ ...s, points: '0', choices: [{ text: 'Ankara', correct: true }] })).toBe('quizEdit.problem.points');
  });

  it('sends true/false as the right statement and drops empty choices', () => {
    const tf = { ...newQuestion('TRUEFALSE'), text: 'Java is compiled.', answerTrue: false };
    const mc = { ...newQuestion('MULTICHOICE'), text: '?', choices: [{ text: 'a', correct: true }, { text: ' ', correct: false }] };
    expect(questionsBody([tf, mc])).toEqual([
      { type: 'TRUEFALSE', text: 'Java is compiled.', points: 1, choices: [{ text: 'False', correct: true }] },
      { type: 'MULTICHOICE', text: '?', points: 1, choices: [{ text: 'a', correct: true }] },
    ]);
  });
});

describe('attempt and forum helpers', () => {
  it('formats the countdown and grades', () => {
    expect(clock(65)).toBe('01:05');
    expect(clock(3725)).toBe('1:02:05');
    expect(clock(-3)).toBe('00:00');
    expect(gradeText(7.5)).toBe('7.5');
    expect(gradeText(6.666666)).toBe('6.67');
    expect(gradeText(null)).toBe('–');
  });

  it('groups activities by section', () => {
    const a = (id: number, section: number) => ({ id, section }) as ActivitySummary;
    const map = activitiesBySection([a(1, 0), a(2, 2), a(3, 9)], [0, 1, 2]);
    expect(map.get(0)!.map((x) => x.id)).toEqual([1]);
    expect(map.get(1)).toEqual([]);
    expect(map.get(2)!.map((x) => x.id)).toEqual([2]);
  });

  it('nests replies under their parents', () => {
    const p = (id: number, parentId: number | null) => ({ id, parentId }) as ForumPost;
    const tree = postTree({ posts: [p(1, null), p(2, 1), p(3, 2), p(4, 1)] })!;
    expect(tree.post.id).toBe(1);
    expect(tree.replies.map((r) => r.post.id)).toEqual([2, 4]);
    expect(tree.replies[0].replies.map((r) => r.post.id)).toEqual([3]);
  });
});
