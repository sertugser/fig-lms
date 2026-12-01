import { describe, expect, it } from 'vitest';
import { gradeView } from './grade-view';

describe('gradeView', () => {
  it('gives the share of the maximum for the bar', () => {
    expect(gradeView(85, 100, null).share).toBe(0.85);
    expect(gradeView(15, 20, null).share).toBe(0.75);
  });

  it('keeps the bar within its ends', () => {
    expect(gradeView(120, 100, null).share).toBe(1);
    expect(gradeView(-5, 100, null).share).toBe(0);
  });

  it('has no bar without a grade or a maximum', () => {
    expect(gradeView(null, 100, 50).share).toBeNull();
    expect(gradeView(5, 0, null).share).toBeNull();
  });

  it('says passed from the pass mark up and below under it', () => {
    expect(gradeView(50, 100, 50).verdict).toBe('passed');
    expect(gradeView(49.99, 100, 50).verdict).toBe('below');
    expect(gradeView(0, 100, 50).verdict).toBe('below');
  });

  it('judges nothing without a pass mark or a grade', () => {
    expect(gradeView(40, 100, null).verdict).toBeNull();
    expect(gradeView(40, 100, 0).verdict).toBeNull();
    expect(gradeView(null, 100, 50).verdict).toBeNull();
  });

  it('places the pass mark on the bar', () => {
    expect(gradeView(40, 80, 60).passShare).toBe(0.75);
    expect(gradeView(40, 80, null).passShare).toBeNull();
  });
});
