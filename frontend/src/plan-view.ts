import { t } from './i18n';

/** "2027-SPRING" as "2027 Spring" ("2027 Bahar" in Turkish). */
export function termName(term: string): string {
  const [year, season] = term.split('-');
  if (season === 'SPRING' || season === 'FALL') return `${year} ${t(`plan.${season}`)}`;
  return term.replace('-', ' ').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

export function loadShare(credits: number, limit: number): number {
  return limit > 0 ? Math.min(1, credits / limit) : 0;
}
