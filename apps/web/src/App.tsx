import type { AppState } from '@lookerr/shared';
import { useCallback, useEffect, useState } from 'react';
import { ACCESS_CHANGED, api, type Failure } from './api.ts';
import { Setup } from './screens/Setup.tsx';
import { NoAccess, SignIn } from './screens/SignIn.tsx';
import { Shell } from './shell/Shell.tsx';
import { Mist } from './ui/Mist.tsx';
import { Message, Sheet } from './ui/parts.tsx';

export interface Start {
  state: AppState | null;
  /** Why coming back from Plex didn't work, if it didn't. */
  problem: Failure | null;
  error: string;
}

export function App({ start }: { start: Start }) {
  const [state, setState] = useState(start.state);
  const [problem, setProblem] = useState(start.problem);
  const refresh = useCallback(async () => {
    setState(await api<AppState>('GET', '/state'));
    setProblem(null);
  }, []);
  useEffect(() => {
    const changed = () => {
      refresh().catch(() => {});
    };
    window.addEventListener(ACCESS_CHANGED, changed);
    return () => window.removeEventListener(ACCESS_CHANGED, changed);
  }, [refresh]);

  return (
    <>
      <Mist />
      {!state ? (
        <Sheet>
          <Message tone="bad">{start.error}</Message>
          <button type="button" className="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </Sheet>
      ) : state.phase !== 'ready' ? (
        <Setup state={state} problem={problem?.message} refresh={refresh} />
      ) : state.user ? (
        <Shell user={state.user} services={state.services} refresh={refresh} />
      ) : problem?.code === 'no_access' ? (
        <NoAccess name={problem.details.name ?? 'someone else'} again={() => setProblem(null)} />
      ) : (
        <SignIn problem={problem?.message} />
      )}
    </>
  );
}
