import { useLayoutEffect, useRef, type MouseEvent } from 'react';

export const pageSize = 30;

export function useCatalogPaging(limit: number, setLimit: (limit: number) => void) {
  const firstNew = useRef<HTMLButtonElement>(null);
  const focusPending = useRef(false);

  function showMore(event: MouseEvent<HTMLButtonElement>) {
    focusPending.current = event.detail === 0;
    setLimit(limit + pageSize);
  }

  // Resume keyboard navigation once, without stealing focus on return from a detail view.
  useLayoutEffect(() => {
    if (!focusPending.current) return;
    focusPending.current = false;
    firstNew.current?.focus();
  }, [limit]);

  return { firstNew, showMore };
}
