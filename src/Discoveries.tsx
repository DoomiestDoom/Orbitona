import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Camera, ChevronLeft, ChevronRight, LayoutGrid, Pause, Play, Ruler, Search, Sparkles, X } from 'lucide-react';
import { discoveries, tourDestination, type TourDestination } from './engine/tourCatalog';
import { discoverySizeIndex, sizeBody } from './engine/sizeCatalog';
import { formatRatio } from './engine/sizeComparison';
import type { OrbitalEngine } from './engine/orbitalEngine';
import type { DiscoveryScene } from './engine/tourScene';
import type { SharedPostcard } from './engine/postcardShare';
import { DestinationInfo } from './Screensaver';
import './discoveries.css';
import { Postcard } from './Postcard';
import { DiscoveryGallery, FavoriteButton, useGalleryResults, type Favorites, type GallerySelection } from './DiscoveryGallery';
import { SizeComparison } from './SizeComparison';

const allFlybys: GallerySelection = { filter: 'All', query: '' };

export function Discoveries({
  engine,
  card,
  favorites,
  close,
  explore,
}: {
  engine: OrbitalEngine;
  card?: SharedPostcard;
  favorites: Favorites;
  close: () => void;
  explore: (subject: TourDestination) => void;
}) {
  // Keep the current selection if midnight passes while someone is reading.
  const [stops] = useState(() => discoveries(new Date()));
  const [subject, setSubject] = useState(() => card ? tourDestination(card.id)! : stops[0]);
  const [paused, setPaused] = useState(() => !!card || matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [view, setView] = useState<'flyby' | 'gallery' | 'postcard' | 'received'>(card ? 'received' : 'flyby');
  const [selection, setSelection] = useState(allFlybys);
  const { filter, query } = selection;
  // A heart can change here, in the grid or in another tab. Keep the
  // current view and search intact if it no longer belongs in Favorites.
  if (filter === 'Favorites' && !favorites.ids.has(subject.id)) {
    setSelection({ filter: 'All', query });
  }
  const results = useGalleryResults(stops, selection, favorites.ids);
  const index = results.indexOf(subject);
  const scope = [filter !== 'All' && filter, query].filter(Boolean).join(' · ');
  const today = subject === stops[0];
  const [pair, setPair] = useState<[number, number]>();
  const returnTo = useRef('.discovery-explore');
  const back = () => {
    returnTo.current = view === 'gallery' ? '.gallery-trigger' : '.discovery-camera';
    setView('flyby');
  };
  const canGoBack = view === 'gallery' || view === 'postcard';
  const body = view === 'flyby' ? discoverySizeIndex(subject) : undefined;
  const reference = body === 3 ? 9 : 3;
  const against = reference === 9 ? 'the Moon' : 'Earth';
  const diameter = body === undefined ? '' : formatRatio(sizeBody(body).radiusKm / sizeBody(reference).radiusKm);
  const dialog = useRef<HTMLDialogElement>(null);
  const [scene, setScene] = useState<DiscoveryScene>();
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const step = (delta: number) => {
    if (results.length <= 1) return;
    const next = results[(index + delta + results.length) % results.length];
    // Keep arrow keys working when the focused Compare button disappears.
    if (dialog.current?.querySelector('.discovery-scale:focus') && discoverySizeIndex(next) === undefined) {
      dialog.current.querySelector<HTMLButtonElement>('.gallery-trigger')?.focus();
    }
    setSubject(next);
  };

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    setScene(engine.startDiscovery());
    return () => {
      engine.endTour();
      el.close();
    };
  }, [engine]);

  useLayoutEffect(() => {
    if (view === 'flyby' && !pair) {
      dialog.current?.querySelector<HTMLButtonElement>(returnTo.current)?.focus();
    }
  }, [view, pair]);

  useLayoutEffect(() => {
    if (!scene) return;
    scene.paused = paused;
    scene.covered = view !== 'flyby';
    scene.show(subject, view === 'received' ? card?.seconds : undefined);
  }, [scene, subject, paused, view, card]);

  const title = {
    postcard: 'Make a postcard',
    received: 'Shared postcard',
    gallery: 'Flyby gallery',
    flyby: 'Discoveries',
  }[view];

  const viewer = (
    <dialog
      ref={dialog}
      data-comparing={!!pair}
      className={'discoveries ' + (view === 'postcard' ? 'editing' : view)}
      aria-label={title}
      onCancel={(event) => {
        if (canGoBack && event.cancelable) {
          event.preventDefault();
          back();
        } else close();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        // Repeated native dialog cancellations can become non-cancelable.
        // Return from a subview before Escape can close the whole dialog.
        if (canGoBack && e.key === 'Escape') {
          // Prevent native dialog cancellation even when the IME owns Escape.
          e.preventDefault();
          if (!e.nativeEvent.isComposing) back();
          return;
        }
        if (view !== 'flyby' || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          if (!e.repeat) step(e.key === 'ArrowRight' ? 1 : -1);
        }
      }}
      onPointerDown={(e) => {
        swipe.current = view === 'flyby' && e.isPrimary && e.button === 0 && !(e.target as Element).closest('button')
          ? { x: e.clientX, y: e.clientY }
          : null;
        if (swipe.current) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerCancel={() => (swipe.current = null)}
      onPointerUp={(e) => {
        if (!swipe.current) return;
        const dx = e.clientX - swipe.current.x;
        const dy = e.clientY - swipe.current.y;
        swipe.current = null;
        if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
      }}
    >
      {view === 'postcard' || view === 'received' ? (
        scene && <Postcard
          subject={subject}
          scene={scene}
          back={back}
          close={close}
          received={view === 'received' ? card : undefined}
        />
      ) : view === 'gallery' ? (
        <DiscoveryGallery
          scene={scene}
          stops={stops}
          current={subject}
          favorites={favorites}
          initial={selection}
          back={back}
          visit={(next, list) => {
            setSubject(next);
            setSelection(list);
            returnTo.current = '.discovery-explore';
            setView('flyby');
          }}
        />
      ) : (
        <>
          <div className="discovery-bar">
            <button
              className="discovery-today"
              aria-disabled={today}
              onClick={() => {
                if (today) return;
                setSelection(allFlybys);
                setSubject(stops[0]);
              }}
            >
              <Sparkles />
              {today ? 'Today’s discovery' : 'Back to today'}
            </button>
            {scope && (
              <button
                className="discovery-filter"
                aria-label={'Show all flybys, clear ' + scope}
                title="Show all flybys"
                onClick={() => {
                  setSelection(allFlybys);
                  dialog.current?.querySelector<HTMLButtonElement>('.gallery-trigger')?.focus();
                }}
              >
                {query && <Search aria-hidden="true" />}
                <bdi>{scope}</bdi>
                <X aria-hidden="true" />
              </button>
            )}
            <button
              className="icon discovery-camera"
              aria-label="Make a postcard"
              title="Make a postcard"
              onClick={() => {
                swipe.current = null;
                setView('postcard');
              }}
            >
              <Camera /><span>Postcard</span>
            </button>
            <button
              className="icon"
              aria-label={paused ? 'Play flyby' : 'Pause flyby'}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </button>
            <button className="icon" aria-label="Close discoveries" onClick={close}>
              <X />
            </button>
          </div>
          <div className="discovery-copy" aria-live="polite" aria-atomic="true">
            <DestinationInfo subject={subject} />
            <div className="discovery-title">
              <h1 className={subject.title.length > 18 ? 'discovery-long' : undefined}>{subject.title}</h1>
              <FavoriteButton stop={subject} favorites={favorites} />
            </div>
            <div className="tour-fact">{subject.fact}</div>
            {body !== undefined && (
              <button
                className="discovery-scale"
                aria-label={'Compare ' + subject.title + ' with ' + against}
                aria-description={'About ' + diameter + ' ' + against + '’s diameter'}
                aria-haspopup="dialog"
                onClick={() => {
                  swipe.current = null;
                  returnTo.current = '.discovery-scale';
                  setPair([reference, body]);
                }}
              >
                <Ruler aria-hidden="true" />
                <span>≈ {diameter} {against}’s diameter</span>
                <b>Compare <ChevronRight aria-hidden="true" /></b>
              </button>
            )}
          </div>
          <div className="discovery-actions">
            <button className="discovery-explore" aria-label={'Explore ' + subject.title} onClick={() => explore(subject)}>
              Explore <ArrowRight />
            </button>
            <nav aria-label="Browse discoveries">
              <button className="icon" aria-label="Previous discovery" disabled={results.length === 1} onClick={() => step(-1)}>
                <ChevronLeft />
              </button>
              <button
                className="gallery-trigger"
                aria-label="Flyby gallery"
                aria-description={'Flyby ' + (index + 1) + ' of ' + results.length + (scope ? ' in ' + scope : '')}
                onClick={() => {
                  swipe.current = null;
                  setView('gallery');
                }}
              >
                <b><LayoutGrid aria-hidden="true" />Gallery</b>
                <span>{index + 1} / {results.length}</span>
              </button>
              <button className="icon" aria-label="Next discovery" disabled={results.length === 1} onClick={() => step(1)}>
                <ChevronRight />
              </button>
            </nav>
          </div>
        </>
      )}
    </dialog>
  );

  return (
    <>
      {viewer}
      {pair && <SizeComparison engine={engine} initial={pair} close={() => setPair(undefined)} />}
    </>
  );
}
