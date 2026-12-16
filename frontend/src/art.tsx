export function ArrowIcon() {
  return (
    <svg className="icon arrow" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M4 10h11M10.5 5.5 15 10l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function EmptyShelfArt() {
  return (
    <svg className="art" viewBox="0 0 200 130" aria-hidden="true">
      <path d="M14 108h172" stroke="var(--color-text)" strokeWidth="3" strokeLinecap="round" />
      <rect x="34" y="50" width="22" height="55" rx="8" fill="var(--course-0)" />
      <rect x="60" y="38" width="18" height="67" rx="8" fill="var(--course-1)" />
      <path d="M40 62h10M64 52h10" stroke="var(--color-surface)" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="86" y="46" width="30" height="59" rx="10" fill="none" stroke="var(--color-border-strong)" strokeWidth="2" strokeDasharray="5 5" />
      <rect x="124" y="60" width="20" height="48" rx="8" fill="var(--course-5)" transform="rotate(16 134 84)" />
      <path d="M170 105c-11-3-15-13-11-23 2-5 6-9 11-14 5 5 9 9 11 14 4 10 0 20-11 23zm0-25v25" fill="var(--color-primary-soft)" stroke="var(--color-primary)" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
export function UnpluggedArt() {
  return (
    <svg className="art" viewBox="0 0 200 130" aria-hidden="true">
      <path d="M8 96c26 0 22-42 52-42h14" fill="none" stroke="var(--color-text)" strokeWidth="3" strokeLinecap="round" />
      <rect x="74" y="40" width="30" height="28" rx="11" fill="var(--course-0)" />
      <path d="M104 47h12M104 61h12" stroke="var(--color-text)" strokeWidth="4" strokeLinecap="round" />
      <rect x="132" y="36" width="34" height="36" rx="13" fill="var(--color-primary-soft)" stroke="var(--color-primary)" strokeWidth="2" />
      <path d="M143 47v3M143 58v3" stroke="var(--color-primary)" strokeWidth="4" strokeLinecap="round" />
      <path d="M166 54c22 0 14 42 26 42" fill="none" stroke="var(--color-text)" strokeWidth="3" strokeLinecap="round" />
      <path d="M120 28l-3-12M130 30l8-9M118 82l-5 11" stroke="var(--course-5)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
const NAV_PATHS = {
  courses: 'M4 5h6.500c.800 0 1.500.700 1.500 1.500V20c0-1.100-.900-2-2-2H4zM20 5h-6.500c-.800 0-1.500.700-1.500 1.500V20c0-1.100.900-2 2-2h6z',
  categories: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  plan: 'M5 6h14v14H5zM5 10h14M9 3v5M15 3v5M9 14.500l2 2 4-4',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3v5M15 3v5M8.500 14h1M11.500 14h1M14.500 14h1M8.500 17h1M11.500 17h1',
  files: 'M3 6h6l2 2h10v11H3zM12 11v5M9.500 13.500 12 11l2.500 2.500',
  advisors: 'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-2.800 2.200-5 5-5 1.300 0 2.400.400 3.300 1.200M16 12.500l2 2 3.500-4M14 20l2.500-2.500L19 20',
  logout: 'M10 5H5v14h5M14 8l4 4-4 4M18 12H9',
  users: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-3.300 2.700-6 6-6s6 2.700 6 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c1.800.700 3 2.500 3 4.500',
} as const;

export function NavIcon({ name }: { name: keyof typeof NAV_PATHS }) {
  return (
    <svg className="icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d={NAV_PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function EmptyCalendarArt() {
  return (
    <svg className="art" viewBox="0 0 200 130" aria-hidden="true">
      <rect x="52" y="22" width="96" height="92" rx="20" fill="var(--color-surface)" stroke="var(--color-text)" strokeWidth="3" />
      <path d="M52 42a20 20 0 0 1 20-20h56a20 20 0 0 1 20 20v6H52z" fill="var(--color-primary-soft)" stroke="var(--color-text)" strokeWidth="3" />
      <path d="M76 12v18M124 12v18" stroke="var(--color-primary)" strokeWidth="5" strokeLinecap="round" />
      {[64, 84, 104, 124].map((x) => (
        <g key={x} fill="var(--color-track)">
          <rect x={x} y="62" width="12" height="12" rx="6" />
          <rect x={x} y="84" width="12" height="12" rx="6" />
        </g>
      ))}
      <path d="M166 96l10 10M176 96l-10 10M30 44h12M36 38v12" stroke="var(--color-primary)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
export function EnrolArt() {
  return (
    <svg className="art" viewBox="0 0 200 130" aria-hidden="true">
      <path d="M30 116h140" stroke="var(--color-text)" strokeWidth="3" strokeLinecap="round" />
      <rect x="66" y="16" width="68" height="100" rx="14" fill="var(--course-soft, var(--color-primary-soft))" stroke="var(--color-text)" strokeWidth="3" />
      <path d="M66 18l40 14v92l-40-8z" fill="var(--course, var(--color-primary))" stroke="var(--color-text)" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="96" cy="76" r="4" fill="var(--color-surface)" />
      <path d="M146 66h30M164 55l12 11-12 11" fill="none" stroke="var(--color-primary)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function EmptyTrayArt() {
  return (
    <svg className="art tray" viewBox="0 0 200 110" aria-hidden="true">
      <path d="M78 8h34l18 18v42H78z" fill="var(--color-surface)" stroke="var(--color-text)" strokeWidth="3" strokeLinejoin="round" />
      <path d="M112 8v18h18M88 36h28M88 48h28" fill="none" stroke="var(--color-text)" strokeWidth="3" strokeLinecap="round" />
      <path d="M44 64h36c2 14 10 18 24 18s22-4 24-18h28v32a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8z" fill="var(--course-soft, var(--color-primary-soft))" stroke="var(--course, var(--color-primary))" strokeWidth="3" strokeLinejoin="round" />
      <path d="M148 28l10-8M52 28l-10-8M154 44h12M46 44H34" stroke="var(--color-primary)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function PaletteIcon() {
  return (
    <svg className="icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3a9 9 0 1 0 0 18c1.400 0 2-.900 2-1.800 0-1.300-1.100-1.500-1.100-2.600 0-.900.700-1.600 1.700-1.600H17c2.400 0 4-1.700 4-4C21 6.600 17 3 12 3z" {...stroke} />
      <path d="M7.500 11.500h.010M10 7.500h.010M14.500 7.500h.010" {...stroke} strokeWidth="3" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg className="icon" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m5 5 10 10M15 5 5 15" {...stroke} />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg className="icon" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m4.500 10.500 3.500 3.500 7.500-8" {...stroke} strokeWidth="2.600" />
    </svg>
  );
}

const ACTIVITY_PATHS: Record<string, string> = {
  ASSIGNMENT: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  QUIZ: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .800-1 1.500v.700M12 17h.010',
  FORUM: 'M4 5h12v8H9l-4 3v-3H4zM16 9h4v8h-1v3l-3-3h-5v-2',
  PAGE: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h4',
  RESOURCE: 'M13 3H7v18h10V7zM13 3v4h4M12 11v6M9.500 14.500 12 17l2.500-2.500',
  URL: 'M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1',
};

/** The icon of an activity or resource type, as Moodle shows one before each activity. */
export function ActivityIcon({ type }: { type: string }) {
  return (
    <svg className={`icon activity-icon is-${type.toLowerCase()}`} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ACTIVITY_PATHS[type] ?? ACTIVITY_PATHS.PAGE} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
