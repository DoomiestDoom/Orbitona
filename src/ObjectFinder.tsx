import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ChevronDown,
  CircleDot,
  Globe2,
  Moon,
  Orbit,
  Search,
  Sun,
  Waypoints,
  X,
} from 'lucide-react';
import { categories, catalogTypes, searchObjects, objectTarget, type ObjectFilter } from './engine/objectSearch';
import type { SceneBody, TourTarget } from './engine/tourTarget';
import { useFinderBackdrop } from './useFinderBackdrop';
import './objectFinder.css';

const icons = {
  'Current scene': CircleDot,
  Planets: Globe2,
  Moons: Moon,
  Asteroids: Waypoints,
  TNOs: CircleDot,
  Stars: Sun,
  Systems: Orbit,
};
const pageSize = 32;
const count = new Intl.NumberFormat('en-US').format;

export function ObjectFinder({
  select,
  close,
  scene,
}: {
  select: (target: TourTarget) => void;
  close: () => void;
  scene?: readonly SceneBody[];
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ObjectFilter>('All');
  // The engine mutates the live array in place as objects merge or split.
  const liveIds = scene?.map((body) => body.id).join(',');
  const results = useMemo(() => searchObjects(query, category, scene), [query, category, scene, liveIds]);
  const featured = !query.trim() && category === 'All';
  return (
    <SearchDialog
      label="Search objects"
      inputLabel="Object name or catalog ID"
      placeholder="Name, catalog ID or type"
      closeLabel="Close object search"
      close={close}
      query={query}
      change={setQuery}
      category={category}
      results={results}
      select={(result) => select(objectTarget(result))}
      render={(result) => {
        const Icon = icons[result.category];
        return (
          <>
            <Icon data-kind={result.category} aria-hidden="true" />
            <span>{result.title}<small>{result.detail}</small></span>
          </>
        );
      }}
      empty={
        <p>
          No matching objects.{' '}
          {category !== 'All' ? (
            <button onClick={() => setCategory('All')}>Search all objects</button>
          ) : 'Try a name, an ID or a type like “ice giants”.'}
        </p>
      }
    >
      <div className="object-caption">
        <span role="status">
          {featured
            ? scene?.length
              ? 'Current scene'
              : 'Explore the catalog'
            : count(results.length) + (results.length === 1 ? ' result' : ' results')}
        </span>
        <label>
          <select
            aria-label="Object type"
            value={category}
            onChange={(e) => setCategory(e.target.value as ObjectFilter)}
          >
            {categories
              .filter((c) => c !== 'Current scene' || scene)
              .map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All objects' : c === 'TNOs' ? 'Kuiper belt & TNOs' : c}
                </option>
              ))}
            {Object.entries(catalogTypes).map(([group, types]) => (
              <optgroup key={group} label={group}>
                {types.map((type) => <option key={type}>{type}</option>)}
              </optgroup>
            ))}
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
      </div>
    </SearchDialog>
  );
}

// Both finders share focus, mobile keyboard sizing and paged list navigation.
// Only one of these modal dialogs can be open at a time.
export function SearchDialog<T>({
  label, inputLabel, placeholder = 'Name or catalog ID', closeLabel, close, query, change,
  category, results, select, render, empty, children,
}: {
  label: string;
  inputLabel: string;
  placeholder?: string;
  closeLabel: string;
  close: () => void;
  query: string;
  change: (query: string) => void;
  category: string;
  results: readonly T[];
  select: (item: T) => void;
  render: (item: T) => ReactNode;
  empty: ReactNode;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const backdrop = useFinderBackdrop(close);
  const restoreInputFocus = useRef(false);
  const [selected, setSelected] = useState(0);
  const [limit, setLimit] = useState(pageSize);
  const active = Math.min(selected, results.length - 1);
  useLayoutEffect(() => {
    setSelected(0);
    setLimit(pageSize);
  }, [query, category]);

  useLayoutEffect(() => {
    const el = dialog.current!;
    // Mobile browsers may shrink only the visual viewport for the keyboard.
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

  useLayoutEffect(() => {
    if (restoreInputFocus.current) {
      restoreInputFocus.current = false;
      input.current?.focus({ preventScroll: true });
    }
    document.getElementById('object-option-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [active, query, category]);

  return (
    <dialog
      ref={dialog}
      className="object-finder"
      aria-label={label}
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        // The scene underneath also listens for Escape, Space and letters.
        e.stopPropagation();
        if (e.key === 'Escape') {
          // A search input can clear the whole query on Escape during IME composition.
          e.preventDefault();
          if (!e.nativeEvent.isComposing) close();
        }
      }}
      {...backdrop}
    >
      <div className="object-window">
        <div className="object-row">
          <Search aria-hidden="true" />
          <input
            ref={input}
            type="search"
            role="combobox"
            aria-label={inputLabel}
            aria-controls="object-results"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-activedescendant={results.length ? 'object-option-' + active : undefined}
            placeholder={placeholder}
            enterKeyHint="go"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (!results.length || e.nativeEvent.isComposing) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                select(results[active]);
              } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const next = Math.max(
                  0,
                  Math.min(results.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)),
                );
                if (next >= limit) setLimit(limit + pageSize);
                setSelected(next);
              }
            }}
          />
          <button aria-label={closeLabel} onClick={close}>
            <X />
          </button>
        </div>
        {children}
        <div
          className="object-scroll"
          key={category + '/' + query}
          onClick={(e) => {
            // Empty-state buttons change category, removing the focused button.
            // Return keyboard users to the input without reopening the keyboard on taps.
            if (!results.length && e.detail === 0 && e.target instanceof HTMLButtonElement) {
              restoreInputFocus.current = true;
            }
          }}
        >
          <div id="object-results" role="listbox" aria-label="Objects">
            {results.slice(0, limit).map((result, i) => (
              <button
                key={i}
                type="button"
                id={'object-option-' + i}
                tabIndex={-1}
                role="option"
                aria-selected={i === active}
                aria-posinset={i + 1}
                aria-setsize={results.length}
                onClick={() => select(result)}
              >
                {render(result)}
                <ArrowRight aria-hidden="true" />
              </button>
            ))}
          </div>
          {results.length > limit && (
            <button
              className="object-more"
              onClick={(e) => {
                setLimit(limit + pageSize);
                // Resume keyboard navigation at the first new result. Leave direct taps alone.
                if (e.detail === 0) {
                  setSelected(limit);
                  restoreInputFocus.current = true;
                }
              }}
            >
              Show more · {count(results.length - limit)} left
            </button>
          )}
          {!results.length && empty}
        </div>
      </div>
    </dialog>
  );
}
