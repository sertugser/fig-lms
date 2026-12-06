import { Link } from 'react-router-dom';
import { AppearanceControls, LanguageControl } from '../components/appearance-controls';
import { t } from '../i18n';

export default function Appearance() {
  return (
    <div className="appearance-page">
      <div>
        <h1>{t('appearance.title')}</h1>
        <p className="muted">{t('appearance.saved')}</p>
      </div>
      <div className="card">
        <AppearanceControls />
        <LanguageControl />
      </div>
      <p>
        <Link className="button secondary" to="/theme-preview">
          {t('appearance.preview')}
        </Link>
      </p>
    </div>
  );
}
