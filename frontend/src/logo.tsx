export function Logo({ height = 28 }: { height?: number }) {
  const width = Math.round((height * 1500) / 384);
  return (
    <>
      <img className="logo on-light" src="/moodle-logo.webp" alt="Moodle" width={width} height={height} />
      <img className="logo on-dark" src="/moodle-logo-dark.webp" alt="Moodle" width={width} height={height} />
    </>
  );
}
