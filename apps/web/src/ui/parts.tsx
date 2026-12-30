import './parts.css';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon.tsx';

export function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <defs>
          <linearGradient id="logo-bars" gradientUnits="userSpaceOnUse" x1="2" y1="4" x2="38" y2="36">
            <stop stopColor="var(--logo-from)" />
            <stop offset="1" stopColor="var(--logo-to)" />
          </linearGradient>
        </defs>
        <path
          d="M5 5v30M14 9.5v21M23 14v12M32 18.5v3"
          stroke="url(#logo-bars)"
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <span>Lookerr</span>
    </div>
  );
}

/** A centered page: setup, sign-in and "no access". */
export function Sheet({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <main className="center">
      <Logo />
      <section className={wide ? 'sheet wide' : 'sheet'}>{children}</section>
    </main>
  );
}

export function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  );
}

const STEPS = ['Claim', 'Plex', 'Server', 'Services'];

export function Steps({ at }: { at: number }) {
  return (
    <ol className="steps" aria-label="Setup steps">
      {STEPS.map((name, i) => (
        <li key={name} className={i < at ? 'past' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
          {name}
        </li>
      ))}
    </ol>
  );
}

const TONES: Record<'good' | 'bad' | 'warn', IconName> = { good: 'check', bad: 'x', warn: 'bang' };

export function Message({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <div className={`message ${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <Icon name={TONES[tone]} />
      <span>{children}</span>
    </div>
  );
}
