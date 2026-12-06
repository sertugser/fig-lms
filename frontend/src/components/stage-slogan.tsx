import { Fragment } from 'react';
import { t } from '../i18n';

export function StageSlogan() {
  const LINES = [t('login.slogan1').split(' '), t('login.slogan2').split(' ')];
  const WORDS = LINES.flat();
  return (
    <h2 id="stage-title" className="stage-slogan">
      {LINES.map((line, row) => (
        <Fragment key={row}>
          {row > 0 && ' '}
          <span className="stage-line">
            {line.map((word, place) => (
              <Fragment key={word}>
                {place > 0 && ' '}
                <span data-word={WORDS.indexOf(word)}>{word}</span>
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </h2>
  );
}
