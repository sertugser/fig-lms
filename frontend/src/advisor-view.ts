import type { AdvisingPerson, AdvisorAssignee } from './api';

/** Which users the advisor screen lists: everyone, those without an advisor, or the students of one advisor. */
export type AdvisorFilter = { kind: 'all' } | { kind: 'none' } | { kind: 'advisor'; username: string };

export const fullName = (p: Pick<AdvisingPerson, 'firstname' | 'lastname'>) => `${p.firstname} ${p.lastname}`;

/** An advisor advises others; a student has an advisor; a user with neither can become either. */
export const isAdvisor = (u: AdvisorAssignee) => u.adviseeCount > 0;

/** The users that match the filter and the search text (username or name, case and Turkish-letter insensitive). */
export function filterAssignees(users: AdvisorAssignee[], filter: AdvisorFilter, query: string): AdvisorAssignee[] {
  const q = fold(query.trim());
  return users.filter((u) => {
    if (filter.kind === 'none' && (u.advisor || isAdvisor(u))) return false;
    if (filter.kind === 'advisor' && u.advisor?.username !== filter.username) return false;
    return !q || fold(`${u.username} ${u.firstname} ${u.lastname}`).includes(q);
  });
}

/**
 * Who may become the advisor of the chosen students: not suspended, without an advisor of their own (advisors and
 * students are separate groups), and not one of the chosen students. Current advisors first, then by name.
 */
export function advisorCandidates(users: AdvisorAssignee[], chosen: string[]): AdvisorAssignee[] {
  return users
    .filter((u) => !u.suspended && !u.advisor && !chosen.includes(u.username))
    .sort((a, b) => Number(isAdvisor(b)) - Number(isAdvisor(a)) || fullName(a).localeCompare(fullName(b)));
}

/** May the user be chosen for a new advisor? Not when they advise others themselves. */
export const canHaveAdvisor = (u: AdvisorAssignee) => !isAdvisor(u);

/** The advisors with how many students each advises, most first. */
export function advisorLoad(users: AdvisorAssignee[]): { advisor: AdvisorAssignee; count: number }[] {
  return users
    .filter(isAdvisor)
    .map((advisor) => ({ advisor, count: advisor.adviseeCount }))
    .sort((a, b) => b.count - a.count || fullName(a.advisor).localeCompare(fullName(b.advisor)));
}

function fold(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
