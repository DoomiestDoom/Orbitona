import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Heart, Search, Sparkles } from 'lucide-react';
import {
  favoriteIds, galleryFilters, galleryPageSize, galleryStops, previewPosition, searchFlybys, type GalleryFilter,
} from './engine/discoveryGallery';
import { readPreference, writePreference } from './engine/preferences';
import type { TourDestination } from './engine/tourCatalog';
import type { DiscoveryScene } from './engine/tourScene';
import { useFlybyPreviews } from './useFlybyPreviews';
import './discoveryGallery.css';

// The app retains this selection between visits even if storage is blocked.
export function useFavoriteFlybys() {
  const [ids, setIds] = useState(() => favoriteIds(readPreference('favoriteFlybys')));
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === 'orbitona.favoriteFlybys' || event.key === null) setIds(favoriteIds(event.newValue));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const toggle = (id: string) => {
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    setIds(next);
    writePreference('favoriteFlybys', JSON.stringify([...next]));
  };
  return { ids, toggle };
}

export type Favorites = ReturnType<typeof useFavoriteFlybys>;

export function FavoriteButton({ stop, favorites, beforeToggle, tabIndex }: {
  stop: TourDestination;
  favorites: Favorites;
  beforeToggle?: () => void;
  tabIndex?: number;
}) {
  const saved = favorites.ids.has(stop.id);
  return (
    <button
      className="icon flyby-heart"
      aria-label={'Favorite ' + stop.title}
      aria-pressed={saved}
      title={saved ? 'Remove from favorites' : 'Add to favorites'}
      tabIndex={tabIndex}
      onClick={() => {
        beforeToggle?.();
        favorites.toggle(stop.id);
      }}
    >
      <Heart aria-hidden="true" />
    </button>
  );
}

export type GallerySelection = { filter: GalleryFilter; query: string };

// The grid and the flyby arrows must use the same ordering, including
// ranked search matches that span more than one page of thumbnails.
export function useGalleryResults(
  stops: readonly TourDestination[], { filter, query }: GallerySelection, ids: ReadonlySet<string>,
) {
  const matches = useMemo(() => query.trim() ? searchFlybys(query) : stops, [query, stops]);
  return useMemo(() => galleryStops(matches, filter, ids), [matches, filter, ids]);
}

export function DiscoveryGallery({ scene, stops, current, favorites, initial, visit, back }: {
  scene?: DiscoveryScene;
  stops: TourDestination[];
  current: TourDestination;
  favorites: Favorites;
  initial: GallerySelection;
  visit: (stop: TourDestination, selection: GallerySelection) => void;
  back: () => void;
}) {
  const [active, setActive] = useState(current);
  // Only choosing a tile changes the list being browsed behind the gallery.
  const [query, setQuery] = useState(initial.query);
  const [filter, setFilter] = useState(initial.filter);
  const search = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const removed = useRef<number | null>(null);
  const showAll = useRef<HTMLButtonElement>(null);
  const focusTarget = useRef<'current' | 'first' | null>('current');
  const results = useGalleryResults(stops, { filter, query }, favorites.ids);
  const [page, setPage] = useState(() => Math.floor(Math.max(0, results.indexOf(current)) / galleryPageSize));
  const pages = Math.ceil(results.length / galleryPageSize);
  // Removing the last favorite on the final page falls back to the previous page.
  const pageIndex = Math.max(0, Math.min(page, pages - 1));
  const start = pageIndex * galleryPageSize;
  const tiles = useMemo(() => results.slice(start, start + galleryPageSize), [results, start]);
  const selected = tiles.includes(active) ? active : tiles[0];
  useFlybyPreviews(scene, grid, tiles);

  const turnPage = (next: number, detail: number) => {
    // When the pressed arrow becomes disabled, keep keyboard navigation in the grid.
    if (detail === 0 && (next === 0 || next === pages - 1)) focusTarget.current = 'first';
    setPage(next);
  };

  useLayoutEffect(() => {
    grid.current!.scrollTop = 0;
    if (focusTarget.current) {
      const selector = focusTarget.current === 'current' ? '[aria-current=true]' : '.flyby-open';
      grid.current?.querySelector<HTMLButtonElement>(selector)?.focus();
      focusTarget.current = null;
    }
  }, [filter, query, pageIndex]);
  useLayoutEffect(() => {
    if (removed.current === null) return;
    const buttons = grid.current!.querySelectorAll<HTMLButtonElement>('.flyby-heart');
    const next = buttons[Math.min(removed.current, buttons.length - 1)] ?? showAll.current ?? search.current;
    removed.current = null;
    next?.focus();
  }, [favorites.ids]);

  return (
    <div className="flyby-gallery">
      <div className="gallery-heading">
        <button className="icon" aria-label="Back to flyby" title="Back to flyby" onClick={back}>
          <ArrowLeft />
        </button>
        <h1>Flyby gallery</h1>
        <span role="status">{results.length.toLocaleString()} {results.length === 1 ? 'flyby' : 'flybys'}</span>
        <div className="segments" role="group" aria-label="Filter flybys">
          {galleryFilters.map((item) => (
            <button
              key={item}
              aria-pressed={item === filter}
              onClick={() => {
                if (item === filter) return;
                setFilter(item);
                setActive(current);
                setPage(0);
              }}
            >
              {item === 'Favorites' && <Heart aria-hidden="true" />}{item}
            </button>
          ))}
        </div>
      </div>
      <div className="gallery-tools">
        <label>
          <Search aria-hidden="true" />
          <input
            ref={search}
            type="search"
            aria-label="Search flybys"
            placeholder="Search flybys"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) {
                // Keep Escape from clearing the search while the IME handles candidate navigation.
                if (event.key === 'Escape') event.preventDefault();
                event.stopPropagation();
                return;
              }
              if (event.key === 'ArrowDown' || event.key === 'Enter') {
                event.preventDefault();
                grid.current?.querySelector<HTMLButtonElement>('.flyby-open')?.focus();
              }
            }}
          />
        </label>
        {pages > 1 && (
          <nav aria-label="Gallery pages">
            <button
              className="icon" aria-label="Previous page" disabled={!pageIndex}
              onClick={(event) => turnPage(pageIndex - 1, event.detail)}
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite">{pageIndex + 1} / {pages.toLocaleString()}</span>
            <button
              className="icon" aria-label="Next page" disabled={pageIndex + 1 >= pages}
              onClick={(event) => turnPage(pageIndex + 1, event.detail)}
            >
              <ChevronRight />
            </button>
          </nav>
        )}
      </div>
      <div
        ref={grid}
        className="gallery-grid"
        role="group"
        aria-label="Flybys"
        aria-description="Use arrow keys to move between flybys. Tab to reach the favorite button."
        onKeyDown={(e) => {
          const columns = getComputedStyle(e.currentTarget).gridTemplateColumns.split(' ').length;
          const i = tiles.indexOf(selected);
          const moves: Record<string, number> = {
            ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - columns, ArrowDown: i + columns,
            Home: 0, End: tiles.length - 1,
          };
          if (!Object.hasOwn(moves, e.key)) return;
          e.preventDefault();
          const selector = (e.target as Element).closest('.flyby-heart') ? '.flyby-heart' : '.flyby-open';
          e.currentTarget.querySelectorAll<HTMLButtonElement>(selector)[moves[e.key]]?.focus();
        }}
      >
        {tiles.map((stop, i) => {
          const tabIndex = selected === stop ? 0 : -1;
          const today = stop === stops[0];
          const position = previewPosition(stop.id);
          return (
            <div key={stop.id} className="flyby-tile" onFocus={() => setActive(stop)}>
              <button
                className="flyby-open"
                tabIndex={tabIndex}
                aria-current={current === stop || undefined}
                aria-label={'View ' + stop.title + ' flyby'}
                aria-describedby={'flyby-kind-' + i}
                onClick={() => visit(stop, { filter, query: query.trim() })}
              >
                {position ? (
                  <span className="flyby-art" style={{ backgroundPosition: position }} />
                ) : (
                  <canvas className="flyby-art" width={256} height={160} data-flyby={stop.id} aria-hidden="true" />
                )}
                <strong>{stop.title}</strong>
                <small id={'flyby-kind-' + i}>
                  {stop.category}{stop.parentName && ' of ' + stop.parentName}
                  {today && <span><Sparkles aria-hidden="true" />Today</span>}
                </small>
              </button>
              <FavoriteButton
                stop={stop} favorites={favorites} tabIndex={tabIndex}
                beforeToggle={() => { if (filter === 'Favorites') removed.current = i; }}
              />
            </div>
          );
        })}
        {!tiles.length && (query.trim() ? (
          <div className="gallery-empty">
            <h2>No matching flybys</h2>
            <button className="secondary" onClick={() => {
              setQuery('');
              search.current?.focus();
            }}>Clear search</button>
          </div>
        ) : (
          <div className="gallery-empty">
            <Heart aria-hidden="true" />
            <h2>No favorites yet</h2>
            <p>Tap the heart on a flyby to keep it here on this device.</p>
            <button className="secondary" ref={showAll} onClick={() => {
              focusTarget.current = 'current';
              setActive(current);
              setPage(Math.floor(stops.indexOf(current) / galleryPageSize));
              setFilter('All');
            }}>Show all flybys</button>
          </div>
        ))}
      </div>
    </div>
  );
}
