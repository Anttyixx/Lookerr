import './setup.css';
import type { AppState, PlexServer } from '@lookerr/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { api, explain } from '../api.ts';
import { Heading, Message, Sheet, Steps } from '../ui/parts.tsx';
import { ConnectionList } from './ConnectionList.tsx';
import { PlexButton } from './PlexButton.tsx';

interface Props {
  state: AppState;
  problem?: string | undefined;
  refresh: () => Promise<void>;
}

export function Setup({ state, problem, refresh }: Props) {
  if (state.phase === 'claim') return <Claim refresh={refresh} />;
  if (state.step === 'server') return <ChooseServer refresh={refresh} />;
  if (state.step === 'services') return <Services refresh={refresh} />;
  return (
    <Sheet>
      <Steps at={1} />
      <Heading title="Sign in with Plex">
        Use the account that owns your Plex server. It becomes the first admin.
      </Heading>
      <PlexButton problem={problem} />
      <p className="tip">
        You’ll sign in on Plex’s own page and come straight back. Lookerr never sees your Plex password.
      </p>
    </Sheet>
  );
}

/** Runs one action at a time and keeps the text of what went wrong. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  };
  return { busy, error, run };
}

function Claim({ refresh }: Pick<Props, 'refresh'>) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      await api('POST', '/setup/claim', { code });
      await refresh();
    });
  };
  return (
    <Sheet>
      <Steps at={0} />
      <Heading title="Set up Lookerr">Enter the setup code to show this server is yours.</Heading>
      <form onSubmit={submit}>
        <label className="field code">
          Setup code
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="XXXX-XXXX"
            maxLength={9}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={!!error}
          />
        </label>
        {error ? (
          <Message tone="bad">{error}</Message>
        ) : (
          <p className="tip">
            The code is in the container log. To see it, run <code>docker logs lookerr</code>
          </p>
        )}
        <button type="submit" className="button big" disabled={busy || code.trim().length < 8}>
          Continue
        </button>
      </form>
    </Sheet>
  );
}

function ChooseServer({ refresh }: Pick<Props, 'refresh'>) {
  const [servers, setServers] = useState<PlexServer[] | null>(null);
  const [chosen, setChosen] = useState('');
  const { busy, error, run } = useAction();
  useEffect(() => {
    run(async () => {
      const list = await api<PlexServer[]>('GET', '/setup/servers');
      setServers(list);
      setChosen(list.find((x) => x.owned)?.id ?? '');
    });
  }, []);
  const otherAccount = () =>
    run(async () => {
      await api('POST', '/setup/other-account');
      await refresh();
    });
  const choose = () =>
    run(async () => {
      await api('POST', '/setup/server', { id: chosen });
      await refresh();
    });
  const none = servers && !servers.some((x) => x.owned);
  return (
    <Sheet>
      <Steps at={2} />
      <Heading title="Choose your server">Only people with access to this server will be able to sign in.</Heading>
      {!!servers?.length && (
        <div className="list" role="radiogroup" aria-label="Plex servers">
          {servers.map((server) => (
            <label key={server.id} className="server">
              <span>
                <strong>{server.name}</strong>
                <small>
                  {server.owned ? 'You own this server' : 'Shared with you. Only its owner can use it here'}
                </small>
              </span>
              <input
                type="radio"
                name="server"
                checked={chosen === server.id}
                disabled={!server.owned}
                onChange={() => setChosen(server.id)}
              />
            </label>
          ))}
        </div>
      )}
      {none && (
        <Message tone="warn">This Plex account doesn’t own a server. Sign in with the account that does.</Message>
      )}
      {error && <Message tone="bad">{error}</Message>}
      {!none && (
        <button type="button" className="button big" disabled={busy || !chosen} onClick={choose}>
          Continue
        </button>
      )}
      <button type="button" className={none ? 'button big' : 'button quiet big'} disabled={busy} onClick={otherAccount}>
        Use a different account
      </button>
    </Sheet>
  );
}

function Services({ refresh }: Pick<Props, 'refresh'>) {
  const { busy, error, run } = useAction();
  const finish = () =>
    run(async () => {
      await api('POST', '/setup/finish');
      await refresh();
    });
  return (
    <Sheet wide>
      <Steps at={3} />
      <Heading title="Connect your apps">
        Add the ones you use. You can skip any and add them later in Settings.
      </Heading>
      <ConnectionList />
      {error && <Message tone="bad">{error}</Message>}
      <button type="button" className="button big" disabled={busy} onClick={finish}>
        Finish setup
      </button>
    </Sheet>
  );
}
