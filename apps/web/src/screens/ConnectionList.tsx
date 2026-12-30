import './connections.css';
import { type Connection, type ConnectionInput, SERVICE_NAMES, type ServiceId, type TestResult } from '@lookerr/shared';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { api, explain } from '../api.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { Message } from '../ui/parts.tsx';

const ABOUT: Record<ServiceId, { job: string; icon: IconName; port: number }> = {
  seerr: { job: 'Finding and requesting movies and TV', icon: 'search', port: 5055 },
  radarr: { job: 'Movies', icon: 'film', port: 7878 },
  sonarr: { job: 'TV', icon: 'tv', port: 8989 },
  lidarr: { job: 'Music', icon: 'music', port: 8686 },
  qbittorrent: { job: 'Downloads', icon: 'down', port: 8080 },
};

/** Used in setup and in Settings. */
export function ConnectionList() {
  const [items, setItems] = useState<Connection[]>([]);
  const [open, setOpen] = useState<ServiceId | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setItems(await api<Connection[]>('GET', '/connections'));
      setError('');
    } catch (e) {
      setError(explain(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Message tone="bad">{error}</Message>;
  return (
    <div className="list">
      {items.map((item) => (
        <div key={item.service} className={open === item.service ? 'service open' : 'service'}>
          <button
            type="button"
            aria-expanded={open === item.service}
            onClick={() => setOpen(open === item.service ? null : item.service)}
          >
            <span className="tile">
              <Icon name={ABOUT[item.service].icon} />
            </span>
            <span className="about">
              <strong>{SERVICE_NAMES[item.service]}</strong>
              <small>{ABOUT[item.service].job}</small>
            </span>
            {item.saved ? (
              <span className="chip">
                <Icon name="check" />
                Connected
              </span>
            ) : (
              <span className="chip off">Not set up</span>
            )}
            <Icon name="chevron" className="chevron" />
          </button>
          {open === item.service && <ConnectionForm item={item} saved={load} />}
        </div>
      ))}
    </div>
  );
}

function ConnectionForm({ item, saved }: { item: Connection; saved: () => Promise<void> }) {
  const name = SERVICE_NAMES[item.service];
  const [form, setForm] = useState<Required<ConnectionInput>>({
    url: item.url,
    method: item.method,
    username: item.username,
    apiKey: '',
    password: '',
  });
  const [busy, setBusy] = useState<'test' | 'save' | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);

  const change = (part: Partial<ConnectionInput>) => {
    setForm({ ...form, ...part });
    // The old answer was about something else.
    setResult(null);
  };
  const send = async (what: 'test' | 'save') => {
    setBusy(what);
    setResult(null);
    try {
      const path = `/connections/${item.service}`;
      const answer =
        what === 'test'
          ? await api<TestResult>('POST', `${path}/test`, form)
          : await api<TestResult>('PUT', path, form);
      setResult(answer);
      if (what === 'save' && answer.ok) {
        setForm({ ...form, apiKey: '', password: '' });
        await saved();
      }
    } catch (e) {
      setResult({ ok: false, message: explain(e) });
    }
    setBusy(null);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send('save');
  };
  const field = (label: string, key: 'url' | 'apiKey' | 'username' | 'password', placeholder: string) => (
    <label className="field">
      {label}
      <input
        type={key === 'apiKey' || key === 'password' ? 'password' : 'text'}
        inputMode={key === 'url' ? 'url' : undefined}
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => change({ [key]: e.target.value })}
        // Keeps the browser from offering to save server keys as website passwords.
        autoComplete={key === 'apiKey' || key === 'password' ? 'new-password' : 'off'}
        autoCapitalize="none"
        spellCheck={false}
      />
    </label>
  );
  const hint = (method: string, empty: string) =>
    item.saved && item.method === method ? 'Saved. Type to replace it' : empty;

  return (
    <form onSubmit={submit}>
      {field('Address', 'url', `http://192.168.1.10:${ABOUT[item.service].port}`)}
      {item.service === 'qbittorrent' && (
        <div className="segments">
          <button type="button" aria-pressed={form.method === 'key'} onClick={() => change({ method: 'key' })}>
            API key
          </button>
          <button
            type="button"
            aria-pressed={form.method === 'password'}
            onClick={() => change({ method: 'password' })}
          >
            Password
          </button>
        </div>
      )}
      {form.method === 'password' ? (
        <>
          {field('Username', 'username', 'admin')}
          {field('Password', 'password', hint('password', 'Password'))}
        </>
      ) : (
        <>
          {field('API key', 'apiKey', hint('key', 'Paste the key'))}
          <p className="tip">
            {item.service === 'qbittorrent'
              ? 'API keys need qBittorrent 5.2 or newer.'
              : `In ${name}, open Settings, then General, and copy the API key.`}
          </p>
        </>
      )}
      {result && <Message tone={result.ok ? 'good' : 'bad'}>{result.message}</Message>}
      <div className="actions">
        <button type="button" className="button quiet" disabled={!!busy} onClick={() => send('test')}>
          {busy === 'test' ? 'Testing…' : 'Test'}
        </button>
        <button type="submit" className="button" disabled={!!busy}>
          {busy === 'save' ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
