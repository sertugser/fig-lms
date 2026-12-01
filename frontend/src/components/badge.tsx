import type { ReactNode } from 'react';
import type { Tone } from '../status-tone';

export function Badge({ tone = 'neutral', testId, children }: { tone?: Tone; testId?: string; children: ReactNode }) {
  return (
    <span className={tone === 'neutral' ? 'badge' : `badge badge-${tone}`} data-testid={testId}>
      {children}
    </span>
  );
}
