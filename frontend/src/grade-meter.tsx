import type { CSSProperties } from 'react';
import type { GradeLook } from './grade-view';

export function Meter({ look }: { look: GradeLook }) {
  if (look.share === null) return <span className="meter empty" aria-hidden="true" />;
  return (
    <span className="meter" aria-hidden="true">
      <span className="fill" style={{ '--share': look.share } as CSSProperties} />
      {look.passShare !== null && <span className="pass" style={{ '--at': look.passShare } as CSSProperties} />}
    </span>
  );
}
