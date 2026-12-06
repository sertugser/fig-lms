import { describe, expect, it } from 'vitest';
import type { CourseDetails } from './api';
import { courseBody, courseFormOf, newCourseForm, splitTags } from './course-form';

const details: CourseDetails = {
  course: {
    shortname: 'CS101',
    fullname: 'Programming',
    visible: true,
    showGrades: false,
    startdate: '2026-09-28T00:00:00Z',
    enddate: null,
    idnumber: null,
  } as CourseDetails['course'],
  contacts: [],
  selfEnrolmentOpen: false,
  options: {
    summary: 'About',
    format: 'WEEKS',
    lang: 'tr',
    newsItems: 3,
    showActivityDates: false,
    enableCompletion: true,
    groupMode: 'SEPARATE',
    roleNames: { EDITING_TEACHER: 'Lecturer' },
    tags: ['ai', 'data'],
  },
};

describe('the course form', () => {
  it('starts a new course with Moodle’s defaults and the proposed dates', () => {
    const f = newCourseForm({ startdate: '2027-02-01T00:00:00Z', enddate: '2028-02-01T00:00:00Z' }, '4');
    expect([f.format, f.numSections, f.newsItems, f.groupMode, f.enableCompletion, f.endOn]).toEqual(['TOPICS', 4, 5, 'NONE', true, true]);
    expect(courseBody(f, true).startdate).toBe('2027-02-01T00:00:00.000Z');
  });

  it('reads an existing course and sends it back unchanged', () => {
    const f = courseFormOf(details, '4');
    expect([f.format, f.lang, f.newsItems, f.tags, f.roleNames.EDITING_TEACHER, f.roleNames.STUDENT]).toEqual(['WEEKS', 'tr', 3, 'ai, data', 'Lecturer', '']);
    const body = courseBody(f, false);
    expect(body.enddate).toBeNull();
    expect(body.showGrades).toBe(false);
    expect(body.options.numSections).toBeNull();
    expect(body.options.tags).toEqual(['ai', 'data']);
  });

  it('splits tags at commas and drops empty ones', () => {
    expect(splitTags(' ai, data,, ')).toEqual(['ai', 'data']);
  });
});
