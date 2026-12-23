import { Fragment, useState } from 'react';
import { AnimatedDisclosure } from '../../components/ui/AnimatedDisclosure';
import { ChevronDownIcon } from '../../components/ui/icons';
import { comparisonRows, sources, type Category } from './comparisonContent';

const FIRST = ['Study direction', 'Organising material'];
const place = (feature: string) => (FIRST.indexOf(feature) + FIRST.length + 1) % (FIRST.length + 1);
const ordered = [...comparisonRows].sort((a, b) => place(a.feature) - place(b.feature));

/** The comparison itself. The page's bars rule its lines, so it draws none of its own. */
export function ComparisonTable({ category }: { category: Category }) {
  const [open, setOpen] = useState<string>();
  return (
    <div className="compare-table" data-slot="table">
      <table aria-label="Lacuna and Quizlet feature comparison">
        <thead>
          <tr data-rule="">
            <th scope="col">
              <span className="sr-only">Feature</span>
            </th>
            <th scope="col" data-ours="">
              Lacuna
            </th>
            <th scope="col">Quizlet</th>
          </tr>
        </thead>
        <tbody>
          {ordered
            .filter((row) => category === 'Everything' || row.category === category)
            .map((row) => {
              const shown = open === row.feature,
                id = `compare-${row.feature.toLowerCase().replaceAll(' ', '-')}`;
              return (
                <Fragment key={row.feature}>
                  <tr>
                    <th scope="row">
                      <button
                        type="button"
                        data-press="none"
                        aria-expanded={shown}
                        aria-controls={id}
                        onClick={() => setOpen(shown ? undefined : row.feature)}
                      >
                        {row.feature}
                        <ChevronDownIcon width={16} height={16} aria-hidden="true" />
                      </button>
                    </th>
                    <td>{row.lacuna}</td>
                    <td data-label="Quizlet">{row.quizlet}</td>
                  </tr>
                  <tr data-rule="" id={id} className="compare-more">
                    <td colSpan={3}>
                      <AnimatedDisclosure open={shown}>
                        <p>
                          {row.note}{' '}
                          <a href={sources[row.source].url} target="_blank" rel="noreferrer">
                            Quizlet source
                          </a>
                        </p>
                      </AnimatedDisclosure>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
        </tbody>
      </table>
    </div>
  );
}
