import type { AppState } from '@lookerr/shared';
import { useCallback, useState } from 'react';
import { api, explain, type Failure } from './api.ts';
import { Setup } from './screens/Setup.tsx';
import { NoAccess, SignIn } from './screens/SignIn.tsx';
import { Mist } from './ui/Mist.tsx';
import { Heading, Message, Sheet } from './ui/parts.tsx';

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
        <Home name={state.user.name} role={state.user.role} refresh={refresh} />
      ) : problem?.code === 'no_access' ? (
        <NoAccess name={problem.details.name ?? 'someone else'} again={() => setProblem(null)} />
      ) : (
        <SignIn problem={problem?.message} />
      )}
    </>
  );
}

/** Stands in until the app shell is built (step 6 of the stage 1 plan). */
function Home({ name, role, refresh }: { name: string; role: string; refresh: () => Promise<void> }) {
  const [error, setError] = useState('');
  const signOut = () =>
    api('POST', '/auth/sign-out')
      .then(refresh)
      .catch((e) => setError(explain(e)));
  return (
    <Sheet>
      <Heading title={`Hello, ${name}`}>
        You’re signed in as {role === 'admin' ? 'an admin' : 'a user'}. The rest of Lookerr is still being built.
      </Heading>
      {error && <Message tone="bad">{error}</Message>}
      <button type="button" className="button quiet" onClick={signOut}>
        Sign out
      </button>
    </Sheet>
  );
}
