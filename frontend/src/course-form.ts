import type { CourseDetails, CourseFormat, GroupMode, Role } from './api';
import { fromLocalInput, isSet, toLocalInput } from './format';

export const ROLES: Role[] = ['STUDENT', 'TEACHER', 'EDITING_TEACHER', 'MANAGER'];

/** Moodle's course settings form, the parts the system has (REQ-CRS-01, -02, -12..15). */
export interface CourseFormState {
  fullname: string;
  shortname: string;
  idnumber: string;
  categoryId: string;
  visible: boolean;
  start: string;
  endOn: boolean;
  end: string;
  summary: string;
  format: CourseFormat;
  numSections: number;
  lang: '' | 'en' | 'tr';
  newsItems: number;
  showGrades: boolean;
  showActivityDates: boolean;
  enableCompletion: boolean;
  groupMode: GroupMode;
  roleNames: Record<Role, string>;
  tags: string;
}

const noRoleNames = (): Record<Role, string> => ({ STUDENT: '', TEACHER: '', EDITING_TEACHER: '', MANAGER: '' });

/** A new course with Moodle's defaults: the dates the backend proposes, topics, 4 sections, 5 announcements. */
export function newCourseForm(defaults: { startdate: string; enddate: string | null }, categoryId: string): CourseFormState {
  return {
    fullname: '',
    shortname: '',
    idnumber: '',
    categoryId,
    visible: true,
    start: toLocalInput(defaults.startdate),
    endOn: isSet(defaults.enddate),
    end: isSet(defaults.enddate) ? toLocalInput(defaults.enddate) : toLocalInput(defaults.startdate),
    summary: '',
    format: 'TOPICS',
    numSections: 4,
    lang: '',
    newsItems: 5,
    showGrades: true,
    showActivityDates: true,
    enableCompletion: true,
    groupMode: 'NONE',
    roleNames: noRoleNames(),
    tags: '',
  };
}

/** An existing course in the form; {@code categoryId} comes from the category list, the details do not carry it. */
export function courseFormOf(d: CourseDetails, categoryId: string): CourseFormState {
  const o = d.options;
  return {
    fullname: d.course.fullname,
    shortname: d.course.shortname,
    idnumber: d.course.idnumber ?? '',
    categoryId,
    visible: d.course.visible,
    start: toLocalInput(d.course.startdate),
    endOn: isSet(d.course.enddate),
    end: isSet(d.course.enddate) ? toLocalInput(d.course.enddate) : toLocalInput(d.course.startdate),
    summary: o.summary,
    format: o.format,
    numSections: 0,
    lang: o.lang ?? '',
    newsItems: o.newsItems,
    showGrades: d.course.showGrades,
    showActivityDates: o.showActivityDates,
    enableCompletion: o.enableCompletion,
    groupMode: o.groupMode,
    roleNames: { ...noRoleNames(), ...o.roleNames },
    tags: o.tags.join(', '),
  };
}

/** "ai, data,, Data " as ["ai", "data", "Data"]: the backend drops blanks and repeats without case. */
export function splitTags(text: string): string[] {
  return text
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '');
}

/** What POST /courses and PUT /courses/{c} take. The number of sections counts only for a new course. */
export function courseBody(f: CourseFormState, isNew: boolean) {
  return {
    fullname: f.fullname,
    shortname: f.shortname,
    idnumber: f.idnumber,
    categoryId: f.categoryId ? Number(f.categoryId) : null,
    startdate: f.start ? fromLocalInput(f.start) : null,
    enddate: f.endOn && f.end ? fromLocalInput(f.end) : null,
    visible: f.visible,
    showGrades: f.showGrades,
    options: {
      summary: f.summary,
      format: f.format,
      numSections: isNew ? f.numSections : null,
      lang: f.lang,
      newsItems: f.newsItems,
      showActivityDates: f.showActivityDates,
      enableCompletion: f.enableCompletion,
      groupMode: f.groupMode,
      roleNames: f.roleNames,
      tags: splitTags(f.tags),
    },
  };
}
