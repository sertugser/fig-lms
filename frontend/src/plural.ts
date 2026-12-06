import { t } from './i18n';

export type Counted = 'course' | 'day' | 'student' | 'gradeItem' | 'hour' | 'min';

/** "1 day", "3 days" (Turkish: "3 gün"). */
export function plural(n: number, word: Counted): string {
  return t(`count.${word}.${n === 1 ? 'one' : 'other'}`, { n });
}
