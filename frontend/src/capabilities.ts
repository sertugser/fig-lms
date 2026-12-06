import { api, ApiError, type CourseAccess } from './api';

/** Moodle capability names the UI asks about (identity/api/Capability.java). */
export const CAN = {
  manageActivities: 'moodle/course:manageactivities',
  grade: 'mod/assign:grade',
  submit: 'mod/assign:submit',
  viewAllGrades: 'moodle/grade:viewall',
  viewOwnGrades: 'moodle/grade:view',
  updateCourse: 'moodle/course:update',
  addNews: 'mod/forum:addnews',
  viewParticipants: 'moodle/course:viewparticipants',
  enrolManual: 'enrol/manual:enrol',
  configureSelf: 'enrol/self:config',
  manageGrades: 'moodle/grade:manage',
  editGrades: 'moodle/grade:edit',
  viewCompletion: 'report/completion:view',
  markComplete: 'moodle/course:markcomplete',
  manageGroups: 'moodle/course:managegroups',
  accessAllGroups: 'moodle/site:accessallgroups',
  viewHiddenSections: 'moodle/course:viewhiddensections',
} as const;

/** The caller's access to a course: null when they may not enter it (not enrolled, 403). */
export async function courseAccess(shortname: string): Promise<CourseAccess | null> {
  try {
    return await api.get<CourseAccess>(`/api/course/courses/${encodeURIComponent(shortname)}/access`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) return null;
    throw e;
  }
}

export function has(access: CourseAccess | null, capability: string): boolean {
  return !!access?.capabilities.includes(capability);
}
