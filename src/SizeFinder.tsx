import { useMemo, useState } from 'react';
import { CircleDot, Globe2, Moon, Rotate3D, Ruler, Sun, Waypoints } from 'lucide-react';
import { SearchDialog } from './ObjectFinder';
import {
  closestSizes, formatDiameter, formatSizeDifference, searchSizes, sizeBody,
} from './engine/sizeComparison';
import { solarRotationInfo } from './engine/solarRotation';
import { closestPeriods, formatPeriodDifference, formatSpinPeriod } from './engine/spinComparison';

const filters = [
  ['all', 'All'], ['system', 'Solar System'], ['planet', 'Exoplanets'], ['star', 'Stars'],
] as const;
const groups = [
  ['system', 'All solar'], ['moon', 'Moons'], ['main', 'Main belt'], ['kuiper', 'Kuiper & more'],
] as const;
type Filter = (typeof filters)[number][0] | (typeof groups)[number][0];

// Keep the order and colors of the two rulers in the main comparison.
function SizePreview({ ratio, picking }: { ratio: number; picking: 0 | 1 }) {
  const scale = 9 / Math.max(1, ratio);
  const radii = picking === 0 ? [scale * ratio, scale] : [scale, scale * ratio];
  return (
    <svg className="size-preview" viewBox="0 0 42 20" aria-hidden="true">
      {radii.map((r, i) => (
        <g key={i} transform={`translate(${10 + i * 22} 10)`} color={i ? 'var(--second-world)' : 'var(--first-world)'}>
          <circle r={r} fill="currentColor" />
          {r < 1 && <circle r="3" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />}
        </g>
      ))}
    </svg>
  );
}

// Match the direction of the angular momentum arrow in SpinView.
function SpinPreview({ tilt }: { tilt: number }) {
  return (
    <svg className="spin-preview" viewBox="-16 -16 32 32" aria-hidden="true">
      <circle r="10" fill="currentColor" fillOpacity=".15" stroke="currentColor" strokeWidth="1.3" />
      <g transform={`rotate(${tilt})`}>
        <path d="M0 14V-12" stroke="currentColor" />
        <path d="M0 -16L-3.5 -10H3.5Z" fill="currentColor" />
        <path d="M-10 0H10" stroke="currentColor" strokeOpacity=".6" strokeWidth="1.2" />
      </g>
    </svg>
  );
}

export function SizeFinder({ spinning, reference, picking, select, close }: {
  spinning: boolean;
  reference: number;
  picking: 0 | 1;
  select: (index: number) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [closest, setClosest] = useState(false);
  const other = sizeBody(reference);
  const activeFilter = groups.some(([key]) => filter === key) ? 'system' : filter;
  const matches = useMemo(
    () => searchSizes(query, spinning ? 'solar' : filter === 'all' ? undefined : filter),
    [query, filter, spinning],
  );
  const results = useMemo(() => {
    if (!closest) return matches;
    return spinning ? closestPeriods(matches, reference) : closestSizes(matches, reference);
  }, [closest, spinning, matches, reference]);

  return (
    <SearchDialog
      label="Choose a body"
      inputLabel="Search comparison bodies"
      placeholder={spinning ? 'Sun, planet or Moon' : undefined}
      closeLabel="Close body search"
      close={close}
      query={query}
      change={setQuery}
      category={filter + (closest ? '-closest' : '')}
      results={results}
      select={(body) => select(body.index)}
      render={(body) => {
        if (spinning) {
          const { tiltDegrees, retrograde } = solarRotationInfo(body.index);
          return (
            <>
              <SpinPreview tilt={tiltDegrees} />
              <span>{body.name}<small>{tiltDegrees.toFixed(2)}° tilt{retrograde && ' · Retrograde'}</small></span>
              <b className="size-measure">
                {formatSpinPeriod(body.index)}
                {closest && <small>{formatPeriodDifference(body.index, reference)}</small>}
              </b>
            </>
          );
        }
        const star = body.index === 0 || body.kind === 'star';
        const moon = body.index === 9 || body.kind === 'moon';
        const Icon = star ? Sun : moon ? Moon : body.kind === 'main' ? Waypoints :
          body.kind === 'kuiper' ? CircleDot : Globe2;
        const ratio = body.radiusKm / other.radiusKm;
        return (
          <>
            {closest ? <SizePreview ratio={ratio} picking={picking} /> :
              <Icon data-kind={star ? 'Stars' : 'Planets'} aria-hidden="true" />}
            <span>{body.name}<small>{body.detail}</small></span>
            <b className="size-measure">
              {formatDiameter(body.index)}
              {closest && <small>{formatSizeDifference(ratio)}</small>}
            </b>
          </>
        );
      }}
      empty={
        <p>
          {spinning ? 'No matching bodies. ' : 'No matching sizes. '}
          {closest && matches.length ? (
            <>{other.name} is already on the other side. <button onClick={() => setClosest(false)}>Show all matches</button></>
          ) : !spinning && filter !== 'all' ? (
            <button onClick={() => setFilter('all')}>Search all bodies</button>
          ) : spinning ? 'Try the Sun, a planet in our system or Earth’s Moon.' :
            'Only objects with a catalog radius are included.'}
        </p>
      }
    >
      {!spinning && (
        <div role="group" className="segments size-filters" aria-label="Body type">
          {filters.map(([key, label]) => (
            <button
              key={key}
              aria-pressed={activeFilter === key}
              onClick={() => { if (activeFilter !== key) setFilter(key); }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {activeFilter === 'system' && (
        <div role="group" className="segments size-filters size-groups" aria-label="Solar System group">
          {groups.map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="size-sort" data-picking={picking}>
        <button
          aria-pressed={closest} aria-describedby="size-reference"
          title={spinning ? 'Compare how long each body takes to turn once relative to the stars' : undefined}
          onClick={() => setClosest(!closest)}
        >
          {spinning ? <Rotate3D aria-hidden="true" /> : <Ruler aria-hidden="true" />}
          {spinning ? 'Closest period' : 'Closest size'}
        </button>
        <span id="size-reference">
          vs <b>{other.name}</b> · {spinning ? formatSpinPeriod(reference) : formatDiameter(reference)}
        </span>
      </div>
      <div className="object-caption" role="status">
        <span>{results.length.toLocaleString('en-US') + (results.length === 1 ? ' result' : ' results')}</span>
        <span>{spinning ? 'Time per turn' : closest ? 'Catalog diameter' : 'Diameter'}</span>
      </div>
    </SearchDialog>
  );
}
