import { afterEach, describe, expect, it } from 'vitest';
import { blankCriterion, cleanCriteria, criterionText } from './completion-view';
import { applyLang } from './i18n';

describe('the completion criteria editor', () => {
  it('starts a criterion with the first sensible choice', () => {
    expect(blankCriterion('ACTIVITY', 'assignment:3', 'CS101')).toEqual({ type: 'ACTIVITY', activityKey: 'assignment:3' });
    expect(blankCriterion('COURSE', null, 'CS101')).toEqual({ type: 'COURSE', otherCourse: 'CS101' });
    expect(blankCriterion('ROLE', null, null).role).toBe('EDITING_TEACHER');
  });

  it('sends only the field each type uses, and self completion once', () => {
    expect(
      cleanCriteria([
        { type: 'SELF', role: 'MANAGER' },
        { type: 'GRADE', gradePass: 60, otherCourse: 'CS101' },
        { type: 'SELF' },
      ]),
    ).toEqual([{ type: 'SELF' }, { type: 'GRADE', gradePass: 60 }]);
  });
});

describe('a criterion as the user reads it', () => {
  afterEach(() => applyLang('en'));
  const c = (type: 'ACTIVITY' | 'ROLE' | 'SELF' | 'GRADE', description: string) => ({ id: 1, type, description, met: false });

  it('is the backend’s text in English', () => {
    expect(criterionText(c('ACTIVITY', 'Activity completion: Lab 1'))).toBe('Activity completion: Lab 1');
  });

  it('is worded by the UI in Turkish, without the English prefix', () => {
    applyLang('tr');
    expect(criterionText(c('ACTIVITY', 'Activity completion: Lab 1'))).toBe('Etkinlik tamamlama: Lab 1');
    expect(criterionText(c('ROLE', 'Marked complete by editingteacher'))).toBe('İşaretleyen rol: Öğretmen');
    expect(criterionText(c('SELF', 'Self completion'))).toBe('Öğrencinin kendi onayı');
    expect(criterionText(c('GRADE', 'Course grade at least 50.0'))).toBe('Ders notu ≥ 50.0');
  });
});
