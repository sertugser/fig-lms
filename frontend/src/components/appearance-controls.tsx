import { useId } from 'react';
import { CheckIcon } from '../art';
import { MODES, STYLES, resolveMode, type ModeChoice, type Style } from '../theme/appearance';
import { PRESETS } from '../theme/color';
import { useTheme } from '../theme/theme-context';
import { Segmented } from './segmented';

const STYLE_NAMES: Record<Style, string> = { soft: 'Soft', plain: 'Plain', glass: 'Glass' };
const MODE_NAMES: Record<ModeChoice, string> = { light: 'Light', dark: 'Dark', system: 'System' };

export function AppearanceControls() {
  const { appearance, change } = useTheme();
  const name = useId();
  const mode = resolveMode(appearance.mode, window.matchMedia('(prefers-color-scheme: dark)').matches);
  const themes = [...PRESETS.map((p) => ({ id: p.id, name: p.name })), { id: 'custom', name: 'Custom' }];
  return (
    <div className="appearance">
      <fieldset className="appearance-block">
        <legend>Colour theme</legend>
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
          Your own colour
        </label>
      </fieldset>
      <Segmented
        legend="Design style"
        value={appearance.style}
        options={STYLES.map((value) => ({ value, label: STYLE_NAMES[value] }))}
        onChange={(style) => change({ style })}
      />
      <Segmented
        legend="Light or dark"
        value={appearance.mode}
        options={MODES.map((value) => ({ value, label: MODE_NAMES[value] }))}
        onChange={(value) => change({ mode: value })}
      />
    </div>
  );
}
