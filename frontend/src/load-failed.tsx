import { UnpluggedArt } from './art';
import { ErrorBox } from './ui';

export function LoadFailed({ title, error }: { title: string; error: unknown }) {
  return (
    <section className="state">
      <UnpluggedArt />
      <div>
        <h2>{title}</h2>
        <ErrorBox error={error} />
        <p>Reload the page to try again.</p>
      </div>
    </section>
  );
}
