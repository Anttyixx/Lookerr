import { useState } from 'react';
import { explain } from '../api.ts';
import { goToPlex } from '../signin.ts';
import { Icon } from '../ui/Icon.tsx';
import { Message } from '../ui/parts.tsx';

export function PlexButton({ problem }: { problem?: string | undefined }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(problem);
  const start = () => {
    setBusy(true);
    setError(undefined);
    goToPlex().catch((e) => {
      setError(explain(e));
      setBusy(false);
    });
  };
  return (
    <>
      {error && <Message tone="bad">{error}</Message>}
      <button type="button" className="button big plex" disabled={busy} onClick={start}>
        <Icon name="play" />
        {busy ? 'Opening Plex…' : 'Continue with Plex'}
      </button>
    </>
  );
}
