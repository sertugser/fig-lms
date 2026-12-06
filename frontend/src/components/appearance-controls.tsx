import { useId } from 'react';
import { CheckIcon } from '../art';
import { LANGUAGES, t, useLanguage } from '../i18n';
import { MODES, resolveMode, type ModeChoice } from '../theme/appearance';
import { PRESETS } from '../theme/color';
import { useTheme } from '../theme/theme-context';
import { Segmented } from './segmented';

const modeName = (mode: ModeChoice) => t(`appearance.${mode}`);

export function AppearanceControls() {
  const { appearance, change } = useTheme();
  const name = useId();
  const mode = resolveMode(appearance.mode, window.matchMedia('(prefers-color-scheme: dark)').matches);
  const themes = [...PRESETS.map((p) => ({ id: p.id, name: p.name })), { id: 'custom', name: t('appearance.custom') }];
  return (
    <div className="appearance">
      <fieldset className="appearance-block">
        <legend>{t('appearance.colourTheme')}</legend>
        <div className="swatches">
          {themes.map((theme) => (
            <label key={theme.id} className="swatch">
              <input
                type="radio"
                name={`${name}-theme`}
                checked={appearance.theme === theme.id}
                onChange={() => change({ theme: theme.id })}
              />
              <span
                className="swatch-dot"
                data-theme={theme.id === 'custom' ? undefined : theme.id}
                data-mode={theme.id === 'custom' ? undefined : mode}
                style={theme.id === 'custom' && appearance.theme !== 'custom' ? { background: appearance.seed } : undefined}
              >
                <CheckIcon />
              </span>
              {theme.name}
            </label>
          ))}
        </div>
        <label className="custom-colour">
          <input
            type="color"
            value={appearance.seed}
            onClick={() => change({ theme: 'custom' })}
            onChange={(e) => change({ theme: 'custom', seed: e.target.value })}
          />
          {t('appearance.ownColour')}
        </label>
      </fieldset>
      <Segmented
        legend={t('appearance.lightDark')}
        value={appearance.mode}
        options={MODES.map((value) => ({ value, label: modeName(value) }))}
        onChange={(value) => change({ mode: value })}
      />
    </div>
  );
}

/** The interface language (English or Turkish), saved in this browser. */
export function LanguageControl() {
  const { chosen, setLang } = useLanguage();
  return <Segmented legend={t('settings.language')} value={chosen} options={LANGUAGES} onChange={setLang} />;
}
