import './shell.css';
import { type CurrentUser, type PageId, pagesFor, type ServiceId } from '@lookerr/shared';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Settings } from '../screens/Settings.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { Logo } from '../ui/parts.tsx';
import { Highlight } from './Highlight.tsx';
import { calm, SPRING, time } from './motion.ts';
import { usePage } from './usePage.ts';

const MENU: Record<PageId, { name: string; icon: IconName }> = {
  discover: { name: 'Discover', icon: 'compass' },
  requests: { name: 'Requests', icon: 'list' },
  queue: { name: 'Queue', icon: 'queue' },
  problems: { name: 'Problems', icon: 'problem' },
  settings: { name: 'Settings', icon: 'gear' },
};

/** Filled in by later build stages. */
const EMPTY: Record<Exclude<PageId, 'settings'>, { title: string; text: string }> = {
  discover: { title: 'Trending now', text: 'Browsing movies, TV and music is still being built.' },
  requests: { title: 'All requests', text: 'Requests are still being built.' },
  queue: { title: 'Downloading now', text: 'The download queue is still being built.' },
  problems: { title: 'Needs attention', text: 'The problems list is still being built.' },
};

/** How far to scroll before the top gradient reaches full height. */
const REACH = 280;

interface Props {
  user: CurrentUser;
  services: ServiceId[];
  refresh: () => Promise<void>;
}

export function Shell({ user, services, refresh }: Props) {
  const pages = pagesFor(user.role, services);
  const [page, go] = usePage(pages);
  const main = useRef<HTMLElement>(null);
  const fade = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = `${MENU[page].name} · Lookerr`;
  }, [page]);

  // The top gradient grows with the scroll distance and shrinks on the way back.
  const onScroll = () => {
    const y = Math.max(main.current?.scrollTop ?? 0, 0);
    fade.current?.style.setProperty('--grown', String(Math.min(y / REACH, 1)));
    fade.current?.style.setProperty('--cover', String(Math.min(y / 90, 1)));
  };

  // Content rises in when the page changes, and never otherwise.
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = 0;
    const parts = main.current?.querySelectorAll('[data-rise]') ?? [];
    parts.forEach((part, i) => {
      part.animate(
        [
          { opacity: 0, translate: '0 18px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: time(420), delay: time(Math.min(i, 8) * 30), easing: SPRING, fill: 'backwards' },
      );
    });
  }, [page]);

  const open = (next: PageId, button: HTMLElement) => {
    button
      .querySelector('svg')
      ?.animate({ scale: ['1', '.75', '1.22', '1'] }, { duration: time(520), easing: 'ease-out' });
    if (next === page) main.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
    go(next);
  };

  return (
    <div className="shell">
      <main ref={main} onScroll={onScroll}>
        {page === 'settings' ? (
          <Settings user={user} refresh={refresh} />
        ) : (
          <>
            <h1 data-rise>{EMPTY[page].title}</h1>
            <div className="empty" data-rise>
              {EMPTY[page].text}
            </div>
          </>
        )}
      </main>
      <div className="fade top" ref={fade} aria-hidden="true">
        <i />
        <b />
      </div>
      <div className="fade bottom" aria-hidden="true" />
      <header>
        <Logo />
      </header>
      <nav aria-label="Main menu">
        <Highlight page={page} />
        {pages.map((id) => (
          <button
            key={id}
            type="button"
            data-page={id}
            aria-current={id === page ? 'page' : undefined}
            onClick={(event) => open(id, event.currentTarget)}
          >
            <Icon name={MENU[id].icon} />
            {MENU[id].name}
          </button>
        ))}
      </nav>
    </div>
  );
}
