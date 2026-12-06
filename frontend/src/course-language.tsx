import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { api, type Assignment, type CourseDetails } from './api';
import { useLanguage, type Lang } from './i18n';

/** The course a path belongs to: its short name, or the id of one of its assignments; nothing outside a course. */
export function courseOfPath(path: string): { course?: string; assignment?: string } {
  const course = /^\/courses\/([^/]+)/.exec(path);
  if (course) return { course: decodeURIComponent(course[1]) };
  const assignment = /^\/assignments\/(\d+)/.exec(path);
  return assignment ? { assignment: assignment[1] } : {};
}

const courseLang = new Map<string, Lang | null>();
const assignmentCourse = new Map<string, string>();

async function forcedLanguage(path: string): Promise<Lang | null> {
  const ref = courseOfPath(path);
  let course = ref.course;
  if (!course && ref.assignment) {
    course = assignmentCourse.get(ref.assignment) ?? (await api.get<Assignment>(`/api/assignment/assignments/${ref.assignment}`)).course;
    assignmentCourse.set(ref.assignment, course);
  }
  if (!course) return null;
  if (!courseLang.has(course)) {
    courseLang.set(course, (await api.get<CourseDetails>(`/api/course/courses/${encodeURIComponent(course)}`)).options.lang);
  }
  return courseLang.get(course) ?? null;
}

/** A course whose settings force a language is shown in it on all its pages (REQ-CRS-12, Moodle "Force language"). */
export function CourseLanguage() {
  const { pathname } = useLocation();
  const { setForced } = useLanguage();
  useEffect(() => {
    let current = true;
    forcedLanguage(pathname)
      .catch(() => null)
      .then((lang) => current && setForced(lang));
    return () => {
      current = false;
    };
  }, [pathname, setForced]);
  return null;
}

/** After a course's settings change, its language is read again. */
export function forgetCourseLanguage(course: string) {
  courseLang.delete(course);
}
