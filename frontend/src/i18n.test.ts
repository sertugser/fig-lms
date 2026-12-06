import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { duration, statusLabel } from './format';
import { applyLang, backendText, errorText, initialLang, locale, t } from './i18n';
import en from './locales/en';
import tr from './locales/tr';
import { termName, warningText } from './plan-view';
import { plural } from './plural';

describe('the interface language', () => {
  afterEach(() => applyLang('en'));

  it('keeps a saved choice, else follows a Turkish browser, else English', () => {
    expect(initialLang('tr', ['en-GB'])).toBe('tr');
    expect(initialLang('en', ['tr-TR'])).toBe('en');
    expect(initialLang(null, ['de-DE', 'tr'])).toBe('tr');
    expect(initialLang(null, ['en-US'])).toBe('en');
    expect(initialLang('fr', [])).toBe('en');
  });

  it('has a Turkish text for every English one, and no empty text', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    for (const [key, text] of Object.entries(tr)) expect(text, key).not.toBe('');
  });

  it('keeps the placeholders of every English text in Turkish', () => {
    const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect(names(tr[key]), key).toEqual(names(en[key]));
  });

  it('fills in placeholders and switches language', () => {
    expect(t('course.enrolled', { course: 'CS201' })).toBe('You are enrolled in CS201.');
    applyLang('tr');
    expect(t('course.enrolled', { course: 'CS201' })).toBe('CS201 dersine kaydoldunuz.');
    expect(locale()).toBe('tr-TR');
  });

  it('words counts, durations, statuses and terms in Turkish', () => {
    applyLang('tr');
    expect(plural(3, 'day')).toBe('3 gün');
    expect(duration(2 * 86400 + 3 * 3600)).toBe('2 gün 3 saat');
    expect(statusLabel('SUBMITTED')).toBe('Notlandırmaya gönderildi');
    expect(termName('2027-SPRING')).toBe('2026-2027 Bahar');
    expect(termName('2027-FALL')).toBe('2027-2028 Güz');
    expect(warningText('2027-SPRING: 16 credits, more than the preferred 12.')).toBe('2026-2027 Bahar: 16 kredi, tercih ettiğiniz 12 kredinin üzerinde.');
  });

  it('words known backend error codes itself, and leaves unknown ones to the backend', () => {
    applyLang('tr');
    expect(errorText('INVALID_LOGIN')).toBe('Geçersiz giriş, lütfen tekrar deneyin.');
    expect(errorText('SOMETHING_NEW')).toBeUndefined();
    expect(errorText(undefined)).toBeUndefined();
    expect(backendText('SUBMISSIONS_CLOSED', 'Submissions closed')).toBe('Teslimler kapandı');
    expect(backendText('SOMETHING_NEW', 'As the backend says')).toBe('As the backend says');
    applyLang('en');
    expect(backendText('SUBMISSIONS_CLOSED', 'Closed by the backend')).toBe('Closed by the backend');
    expect(new ApiError(500, 'HTTP_500', 'x', null).code).toBe('HTTP_500');
  });
});
