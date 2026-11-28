import { describe, expect, it } from 'vitest';
import { csrfToken, toApiError } from './api';
import { bytes, duration, fromLocalInput, grade, isSet, timeRemaining } from './format';

describe('format', () => {
  it('treats null and the epoch as no date', () => {
    expect(isSet(null)).toBe(false);
    expect(isSet('1970-01-01T00:00:00Z')).toBe(false);
    expect(isSet('2026-11-28T10:00:00Z')).toBe(true);
    expect(fromLocalInput('')).toBe('1970-01-01T00:00:00.000Z');
  });

  it('words the time remaining like Moodle', () => {
    expect(timeRemaining(null)).toBe('No due date');
    expect(timeRemaining(2 * 86400 + 3 * 3600)).toBe('2 days 3 hours');
    expect(timeRemaining(-3600)).toBe('Assignment is overdue by: 1 hour');
    expect(duration(30)).toBe('less than a minute');
  });

  it('formats sizes and grades', () => {
    expect(bytes(20 * 1024 * 1024)).toBe('20 MB');
    expect(bytes(1000)).toBe('1000 bytes');
    expect(grade(33.3333, 100)).toBe('33.33 / 100');
    expect(grade(null)).toBe('–');
  });
});

describe('api', () => {
  it('reads the CSRF token from the cookie', () => {
    expect(csrfToken('a=1; XSRF-TOKEN=abc%3D%3D; b=2')).toBe('abc==');
    expect(csrfToken('a=1')).toBeNull();
  });

  it('turns the error body into a code and a message', () => {
    const e = toApiError(409, { error: 'PREREQUISITES_MISSING', message: 'Complete CS101 first' });
    expect(e.code).toBe('PREREQUISITES_MISSING');
    expect(e.message).toBe('Complete CS101 first');
    expect(toApiError(502, 'Bad gateway').code).toBe('HTTP_502');
  });
});
