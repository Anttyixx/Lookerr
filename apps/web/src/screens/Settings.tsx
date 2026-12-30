import './settings.css';
import { type CurrentUser, isHomeAddress, type People, type Person, type Role } from '@lookerr/shared';
import { useEffect, useState } from 'react';
import { api, explain } from '../api.ts';
import { Message } from '../ui/parts.tsx';
import { ConnectionList } from './ConnectionList.tsx';

const exposed = () => window.location.protocol === 'http:' && !isHomeAddress(window.location.hostname);

export function Settings({ user, refresh }: { user: CurrentUser; refresh: () => Promise<void> }) {
  return (
    <div className="settings">
      <h1 className="unseen">Settings</h1>
      {user.role === 'admin' && (
        <>
          {exposed() && (
            <Message tone="warn">
              Lookerr is open to the internet without HTTPS, so sign-ins and keys can be read on the way. Put it behind
              a reverse proxy or tunnel that adds HTTPS.
            </Message>
          )}
          <section data-rise>
            <h2>Connections</h2>
            <p>The apps Lookerr works with. Features for apps you don’t connect stay hidden.</p>
            <ConnectionList live changed={refresh} />
          </section>
          <PeopleList me={user.id} />
        </>
      )}
      <Account user={user} refresh={refresh} />
    </div>
  );
}

const ROLES: { role: Role; name: string }[] = [
  { role: 'admin', name: 'Admin' },
  { role: 'user', name: 'User' },
];

function Face({ id, name }: Pick<Person, 'id' | 'name'>) {
  return (
    <span className="face" style={{ background: `hsl(${(id * 137 + 110) % 360} 45% 32%)` }} aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}

function PeopleList({ me }: { me: number }) {
  const [data, setData] = useState<People | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<People>('GET', '/people')
      .then(setData)
      .catch((e) => setError(explain(e)));
  }, []);
  const change = async (person: Person, role: Role) => {
    if (person.role === role) return;
    setBusy(person.id);
    setError('');
    try {
      setData(await api<People>('PUT', `/people/${person.id}/role`, { role }));
    } catch (e) {
      setError(explain(e));
    }
    setBusy(null);
  };
  return (
    <section data-rise>
      <h2>People</h2>
      <p>
        {data ? `Anyone with access to ${data.server} in Plex can sign in. ` : ''}People appear here after they first
        sign in.
      </p>
      {error && <Message tone="bad">{error}</Message>}
      {data && (
        <div className="list">
          {data.people.map((person) => (
            <div key={person.id} className="person">
              <Face id={person.id} name={person.name} />
              <span className="who">
                <strong>{person.name}</strong>
                <small>{person.owner ? 'Owns the Plex server' : person.signedIn ? 'Signed in' : 'Signed out'}</small>
              </span>
              {person.owner || person.id === me ? (
                <span className="chip off">{person.owner ? 'Always admin' : 'You'}</span>
              ) : (
                // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be laid out inline everywhere
                <span className="segments" role="group" aria-label={`Role for ${person.name}`}>
                  {ROLES.map(({ role, name }) => (
                    <button
                      key={role}
                      type="button"
                      aria-pressed={person.role === role}
                      disabled={busy === person.id}
                      onClick={() => change(person, role)}
                    >
                      {name}
                    </button>
                  ))}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Account({ user, refresh }: { user: CurrentUser; refresh: () => Promise<void> }) {
  const [error, setError] = useState('');
  const signOut = () =>
    api('POST', '/auth/sign-out')
      .then(() => {
        // The next person starts on their own first page.
        window.history.replaceState(null, '', '/');
        return refresh();
      })
      .catch((e) => setError(explain(e)));
  return (
    <section data-rise>
      <h2>Your account</h2>
      {error && <Message tone="bad">{error}</Message>}
      <div className="list">
        <div className="person">
          <Face id={user.id} name={user.name} />
          <span className="who">
            <strong>{user.name}</strong>
            <small>Signed in with Plex as {user.role === 'admin' ? 'an admin' : 'a user'}</small>
          </span>
          <button type="button" className="button quiet" onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>
    </section>
  );
}
