import { Fragment } from 'react';

const LINES = [
  ['Your', 'campus,'],
  ['in', 'your', 'colour.'],
];
const WORDS = LINES.flat();

export function StageSlogan() {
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
