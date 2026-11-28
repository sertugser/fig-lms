/** The Fig LMS mark: a fig leaf on the accent colour. Decorative; the name is always written next to it. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo">
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path
        d="M16 7c-4.5 2.2-7 6-7 10.2C9 21.5 12.2 25 16 25s7-3.5 7-7.8C23 13 20.5 9.2 16 7z"
        fill="var(--accent-text)"
        opacity="0.95"
      />
      <path d="M16 11v12M16 15l-3-2M16 18l3-2" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}
