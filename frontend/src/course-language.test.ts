import { describe, expect, it } from 'vitest';
import { courseOfPath } from './course-language';

describe('the course a page belongs to', () => {
  it('is in the path of course pages and assignment pages', () => {
    expect(courseOfPath('/courses/CS101')).toEqual({ course: 'CS101' });
    expect(courseOfPath('/courses/CS%20201/grades')).toEqual({ course: 'CS 201' });
    expect(courseOfPath('/assignments/12/submissions/student1')).toEqual({ assignment: '12' });
  });

  it('is none elsewhere', () => {
    expect(courseOfPath('/plan')).toEqual({});
    expect(courseOfPath('/admin/courses/new')).toEqual({});
  });
});
