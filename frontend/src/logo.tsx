export function Logo({ height = 28 }: { height?: number }) {
  return <img className="logo" src="/moodle-logo.webp" alt="Moodle" width={Math.round((height * 1500) / 384)} height={height} />;
}
