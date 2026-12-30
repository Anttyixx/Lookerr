import type { PageId } from '@lookerr/shared';
import { useCallback, useEffect, useState } from 'react';

const read = () => window.location.pathname.split('/')[1] ?? '';

/** Keeps the page in the address, so links, reload and Back all work. */
export function usePage(pages: PageId[]): [PageId, (page: PageId) => void] {
  const [path, setPath] = useState(read);
  useEffect(() => {
    const back = () => setPath(read());
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  // A page this person can't see falls back to their first one.
  const page = pages.find((x) => x === path) ?? pages[0] ?? 'settings';
  useEffect(() => {
    if (path === page) return;
    window.history.replaceState(null, '', `/${page}`);
    // Remembered, so that a menu item appearing later doesn't move them.
    setPath(page);
  }, [path, page]);
  const go = useCallback((next: PageId) => {
    if (read() !== next) window.history.pushState(null, '', `/${next}`);
    setPath(next);
  }, []);
  return [page, go];
}
