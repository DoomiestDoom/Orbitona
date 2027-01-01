import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Box, Search, Telescope, X } from 'lucide-react';
import { hostForStar } from './engine/exoplanets';
import { multipleFor } from './engine/multipleSystems';
import {
  browseStars,
  compareStars,
  pairOrders,
  skyAngleLabel,
  starGapLabel,
  starOrders,
  starSeparation,
  starTint,
  STARS,
  type Star,
} from './engine/stars';
import { useFinderBackdrop } from './useFinderBackdrop';

const distance = (s: Star) =>
  s.distanceLy === null ? 'Unknown' : Number(s.distanceLy.toPrecision(3)).toLocaleString('en-US') + ' ly';
const count = STARS.length.toLocaleString('en-US');
const firstPage = { limit: 30, focusIndex: -1 };
const nextPage = 50;

function systemLabel(star: Star) {
  const host = hostForStar(star);
  const multiple = multipleFor(host?.name ?? star.name);
  const planets = host?.planets.length ?? 0;
  return [
    multiple && multiple.stars.length + ' stars',
    planets ? planets + (planets === 1 ? ' planet' : ' planets') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function StarFinder({
  select,
  close,
  systems,
  reference,
}: {
  reference?: Star;
  select: (s: Star) => void;
  close: () => void;
  systems: (q: string) => void;
}) {
  const [value, setValue] = useState('');
  const [sort, setSort] = useState(0);
  const choices = reference ? pairOrders : starOrders;
  const order = choices[sort];
  const title = reference ? 'Compare with ' + reference.name : 'Find a star';
  const [{ limit, focusIndex }, setPage] = useState(firstPage);
  const stars = useMemo(
    () =>
      reference ? compareStars(reference, value, pairOrders[sort]) : browseStars(value, starOrders[sort]),
    [reference, value, sort],
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const backdrop = useFinderBackdrop(close);

  useLayoutEffect(() => {
    const el = dialog.current!;
    const viewport = window.visualViewport;
    const resize = () => el.style.setProperty('--finder-height', (viewport?.height ?? innerHeight) + 'px');
    resize();
    viewport?.addEventListener('resize', resize);
    el.showModal();
    input.current!.focus();
    return () => {
      viewport?.removeEventListener('resize', resize);
      el.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="star-overlay"
      aria-label={title}
      onCancel={close}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          // A search input can clear the whole query on Escape during IME composition.
          e.preventDefault();
          if (!e.nativeEvent.isComposing) close();
        }
      }}
      {...backdrop}
    >
      <div className="star-finder star-browser surface">
        <div className="mw-row">
          <h2>{title}</h2>
          {!reference && (
            <button className="exo-more" aria-label="Search exoplanets" onClick={() => systems(value)}>
              <Telescope aria-hidden="true" /> Exoplanets
            </button>
          )}
          <button aria-label="Close search" onClick={close}>
            <X />
          </button>
        </div>
        <label>
          <Search aria-hidden="true" />
          <input
            ref={input}
            type="search"
            aria-label="Search stars"
            enterKeyHint="go"
            placeholder="Name, ID or constellation"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setPage(firstPage);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              // Closing restores focus to Find a star. Don't activate it again.
              e.preventDefault();
              if (stars.length) select(stars[0]);
            }}
          />
        </label>
        <div className="mw-choices star-order" role="group" aria-label="Browse stars">
          {choices.map((choice, i) => (
            <button
              key={choice}
              aria-pressed={order === choice}
              disabled={choice === '3D gap' && reference?.distanceLy === null}
              onClick={() => {
                if (order === choice) return;
                setSort(i);
                setPage(firstPage);
              }}
            >
              {choice === 'Highlights' && value.trim() ? 'Best match' : choice}
            </button>
          ))}
        </div>
        <div className="star-caption" role="status">
          <span>
            {reference || value.trim()
              ? stars.length.toLocaleString('en-US') + (stars.length === 1 ? ' match' : ' matches')
              : count + ' stars'}
          </span>
          {reference ? (
            <span>
              {reference.distanceLy === null
                ? 'No distance for this star'
                : order === '3D gap'
                  ? 'Estimated 3D gap · Sky angle'
                  : 'Sky angle · Estimated 3D gap'}
            </span>
          ) : (
            <span>{order === 'Nearest' ? 'Distance from the Sun' : 'Lower mag = brighter from Earth'}</span>
          )}
        </div>
        <div className="star-results" key={order + value} data-order={order}>
          {stars.slice(0, limit).map((s, i) => {
            const pair = reference && starSeparation(reference, s);
            return (
              <button
                className="star-result"
                key={s.id}
                autoFocus={i === focusIndex}
                onClick={() => select(s)}
              >
                <span className="star-name">
                  <i aria-hidden="true" style={{ color: starTint(s.bv) }} />
                  <b>{s.name}</b>
                  <small>
                    {[s.constellation, reference ? distance(s) : systemLabel(s)].filter(Boolean).join(' · ')}
                  </small>
                </span>
                {pair ? (
                  <span className="star-measures">
                    {skyAngleLabel(pair.angle)}
                    <small>{starGapLabel(pair.gap)}</small>
                  </span>
                ) : (
                  <span className="star-measures">
                    {s.distanceLy === null ? 'Dist. unknown' : distance(s)}
                    <small>{s.magnitude === null ? 'Mag unknown' : s.magnitude.toFixed(2) + ' mag'}</small>
                  </span>
                )}
              </button>
            );
          })}
          {stars.length > limit && (
            <button
              onClick={(e) => {
                // Resume keyboard navigation at the first new star without moving focus on taps.
                const focusNew = e.detail === 0;
                setPage(({ limit }) => ({
                  limit: limit + nextPage,
                  focusIndex: focusNew ? limit : -1,
                }));
              }}
            >
              More results
            </button>
          )}
          {!stars.length && (
            <p>
              {reference
                ? 'Choose a different catalog star.'
                : 'No matches in this catalog. Try Sirius, HIP 91262 or Orion.'}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}

export function StarInfo({
  star: s,
  reference,
  compare,
  swap,
  travel,
  sky,
  switchView,
  close,
}: {
  star: Star;
  reference?: Star;
  compare: () => void;
  swap: () => void;
  travel: () => void;
  sky: boolean;
  switchView: () => void;
  close: () => void;
}) {
  const summary = systemLabel(s);
  const id = s.hip ? 'HIP ' + s.hip : s.aliases.find((a) => a.startsWith('Gl ') || a.startsWith('2MASS '));
  const pair = reference && starSeparation(reference, s);
  const canMap = s.distanceLy !== null && reference?.distanceLy !== null;
  return (
    <aside className="star-info surface" aria-label={reference ? 'Star comparison' : 'Selected star'}>
      <div className="mw-row">
        <h2>{reference ? 'Star pair' : s.name}</h2>
        <button
          className="star-compare"
          onClick={compare}
          aria-haspopup="dialog"
          aria-label={reference ? 'Change comparison star' : 'Compare'}
        >
          {reference ? 'Change' : 'Compare'}
        </button>
        <button aria-label={reference ? 'End comparison' : 'Clear star'} onClick={close}>
          <X />
        </button>
      </div>
      {reference && pair ? (
        <div className="star-pair" role="status" aria-atomic="true">
          <p>Distance from the Sun</p>
          <dl>
            {[reference, s].map((star) => (
              <div key={star.id}>
                <dt>{star.name}</dt>
                <dd>{distance(star)}</dd>
              </div>
            ))}
          </dl>
          <dl>
            <div>
              <dt>Sky angle</dt>
              <dd>{skyAngleLabel(pair.angle)}</dd>
            </div>
            <div>
              <dt>3D gap</dt>
              <dd>{starGapLabel(pair.gap)}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <>
          <p>{[s.constellation, id !== s.name ? id : undefined].filter(Boolean).join(' · ')}</p>
          <dl>
            <div>
              <dt>Distance</dt>
              <dd>{distance(s)}</dd>
            </div>
            <div>
              <dt>Spectrum</dt>
              <dd>{s.spectral || 'Unknown'}</dd>
            </div>
            <div>
              <dt>Apparent mag.</dt>
              <dd>{s.magnitude?.toFixed(2) ?? 'Unknown'}</dd>
            </div>
          </dl>
        </>
      )}
      <div className="star-trips">
        {reference ? (
          <button className="star-travel" onClick={swap}>
            <ArrowLeftRight /> Swap
          </button>
        ) : (
          <button className="star-travel" onClick={travel} aria-label={'Travel to ' + s.name}>
            Travel{summary ? ' · ' + summary.split(' · ')[0] : ''}
          </button>
        )}
        {canMap && (
          <button className="star-switch" onClick={switchView}>
            {sky ? (
              <>
                <Box /> Show in 3D
              </>
            ) : (
              <>
                <Telescope /> Show in sky
              </>
            )}
          </button>
        )}
      </div>
    </aside>
  );
}
