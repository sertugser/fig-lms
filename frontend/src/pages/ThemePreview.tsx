import { useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckIcon, CloseIcon, EmptyTrayArt, UnpluggedArt } from '../art';
import { Badge } from '../components/badge';
import { Segmented } from '../components/segmented';
import { Meter } from '../grade-meter';
import { gradeView } from '../grade-view';
import { STYLES, applyAppearance, type Style } from '../theme/appearance';
import { PRESETS, type Mode } from '../theme/color';
import { useTheme } from '../theme/theme-context';

const MODES: Mode[] = ['light', 'dark'];

export default function ThemePreview() {
  const [query] = useSearchParams();
  const { appearance } = useTheme();
  const wanted = <T extends string>(key: string, all: T[]) => all.filter((value) => !query.get(key) || query.get(key) === value);
  const themes = wanted('theme', [...PRESETS.map((p) => p.id), 'custom']);
  const styles = wanted('style', [...STYLES]);
  const modes = wanted('mode', MODES);
  return (
    <>
      <h1>Theme preview</h1>
      <p className="muted">
        Every colour theme in every design style, light and dark, with the same components. The custom theme uses your own
        colour.
      </p>
      <div className="preview-grid">
        {themes.flatMap((theme) =>
          styles.flatMap((style) =>
            modes.map((mode) => <Frame key={`${theme}-${style}-${mode}`} theme={theme} style={style} mode={mode} seed={appearance.seed} />),
          ),
        )}
      </div>
    </>
  );
}

function Frame({ theme, style, mode, seed }: { theme: string; style: Style; mode: Mode; seed: string }) {
  const [tab, setTab] = useState<'one' | 'two' | 'three'>('one');
  const paint = (element: HTMLElement | null) => {
    if (element) applyAppearance(element, { theme, style, mode, seed }, false);
  };
  const title = `${theme} · ${style} · ${mode}`;
  return (
    <section className="preview-frame" ref={paint} data-theme={theme} data-style={style} data-mode={mode} aria-label={title}>
      <h2>{title}</h2>
      <div className="preview-floating">
        <div className="preview-stripes" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
            <span key={n} className={`c${n}`} />
          ))}
        </div>
        <div className="preview-bar">
          <strong>Floating bar</strong>
          <span className="muted">secondary text</span>
          <span className="avatar" aria-hidden="true">
            AD
          </span>
        </div>
      </div>
      <div className="card">
        <h3>Card title</h3>
        <p className="muted">
          Body text with a <a href="#preview">link</a> and secondary text.
        </p>
        <div className="actions">
          <button type="button">Primary</button>
          <button type="button" className="secondary">
            Secondary
          </button>
          <button type="button" className="quiet">
            Quiet
          </button>
          <button type="button" disabled>
            Disabled
          </button>
          <button type="button" aria-busy="true">
            Saving
          </button>
        </div>
        <label>
          Text input
          <input placeholder="Placeholder" />
        </label>
        <label>
          Select
          <select defaultValue="one">
            <option value="one">First option</option>
            <option value="two">Second option</option>
          </select>
        </label>
        <label className="inline">
          <input type="checkbox" defaultChecked /> Checkbox
        </label>
      </div>
      <div className="preview-badges">
        <Badge>Neutral</Badge>
        <Badge tone="primary">Primary</Badge>
        <Badge tone="success">Passed</Badge>
        <Badge tone="warning">Draft</Badge>
        <Badge tone="danger">Late</Badge>
      </div>
      <Segmented
        legend="Tabs"
        value={tab}
        options={[
          { value: 'one', label: 'Coming up' },
          { value: 'two', label: 'No date' },
          { value: 'three', label: 'Past' },
        ]}
        onChange={setTab}
      />
      <div className="preview-courses">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
          <span key={n} className={`preview-course c${n}`}>
            <b>C{n}</b>
            <span>Course</span>
          </span>
        ))}
      </div>
      <div className="card c0">
        <div className="ruler" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className={i < 6 ? 'is-past' : i === 6 ? 'is-now' : undefined} />
          ))}
        </div>
        <div className="preview passed">
          <Meter look={gradeView(78, 100, 50)} />
          <p>Passes · pass mark 50</p>
        </div>
        <div className="preview below">
          <Meter look={gradeView(40, 100, 50)} />
          <p>Below the pass mark of 50</p>
        </div>
        <span className="load" aria-hidden="true">
          <span style={{ transform: 'scaleX(0.55)' } as CSSProperties} />
        </span>
      </div>
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Grade</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>First row</td>
            <td>85</td>
          </tr>
          <tr>
            <td>Second row</td>
            <td>
              <span className="mark">40</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div className="toast preview-toast">
        <span className="toast-mark">
          <CheckIcon />
        </span>
        <span className="toast-text">Your changes have been saved.</span>
        <button type="button" className="quiet icon-only" aria-label="Dismiss example">
          <CloseIcon />
        </button>
      </div>
      <div className="card" aria-hidden="true">
        <span className="bone wide" />
        <span className="bone" />
      </div>
      <div className="state">
        <EmptyTrayArt />
        <p className="muted">Nothing here yet.</p>
      </div>
      <div className="state">
        <UnpluggedArt />
        <div className="alert error">The server could not answer. Try again.</div>
        <div className="alert warn">A warning about the plan.</div>
        <div className="alert ok">Everything is in order.</div>
      </div>
    </section>
  );
}
