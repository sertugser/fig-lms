import { UnpluggedArt } from './art';
import { t } from './i18n';
import { ErrorBox } from './ui';

export function LoadFailed({ title, error }: { title: string; error: unknown }) {
  return (
    <section className="state">
      <UnpluggedArt />
      <div>
        <h2>{title}</h2>
        <ErrorBox error={error} />
        <p>{t('common.reloadHint')}</p>
      </div>
    </section>
  );
}
