export interface GradeLook {
  share: number | null;
  passShare: number | null;
  verdict: 'passed' | 'below' | null;
}

const within = (n: number) => Math.min(1, Math.max(0, n));

export function gradeView(value: number | null, max: number, pass: number | null): GradeLook {
  const passes = pass !== null && pass > 0;
  return {
    share: value === null || max <= 0 ? null : within(value / max),
    passShare: passes && max > 0 ? within(pass / max) : null,
    verdict: value === null || !passes ? null : value >= pass ? 'passed' : 'below',
  };
}
