import './connections.css';
import {
  type Connection,
  type ConnectionInput,
  SERVICE_NAMES,
  type ServiceId,
  type ServiceStatus,
  type TestResult,
} from '@lookerr/shared';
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

/** Used in setup and in Settings. `live` also shows whether each app is answering. */
export function ConnectionList({ live, changed }: { live?: boolean; changed?: () => Promise<void> }) {
  const [status, setStatus] = useState<ServiceStatus>({});
  const [items, setItems] = useState<Connection[]>([]);
  const [open, setOpen] = useState<ServiceId | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setItems(await api<Connection[]>('GET', '/connections'));
      setError('');
      if (live) setStatus(await api<ServiceStatus>('GET', '/connections/status'));
    } catch (e) {
      setError(explain(e));
    }
  }, [live]);
  const saved = async () => {
    await load();
    await changed?.();
  };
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
            <Chip saved={item.saved} status={status[item.service]} />
            <Icon name="chevron" className="chevron" />
          </button>
          {open === item.service && (
            <ConnectionForm item={item} status={status[item.service]} saved={saved} removable={!!live} />
          )}
        </div>
      ))}
    </div>
  );
}

function Chip({ saved, status }: { saved: boolean; status: TestResult | undefined }) {
  if (!saved) return <span className="chip off">Not set up</span>;
  if (status && !status.ok) {
    return (
      <span className="chip failed">
        <Icon name="bang" />
        {status.reason === 'offline' ? 'Offline' : 'Needs fixing'}
      </span>
    );
  }
  return (
    <span className="chip">
      <Icon name="check" />
      Connected
    </span>
  );
}

interface FormProps {
  item: Connection;
  status: TestResult | undefined;
  saved: () => Promise<void>;
  removable: boolean;
}

function ConnectionForm({ item, status, saved, removable }: FormProps) {
  const name = SERVICE_NAMES[item.service];
  const [form, setForm] = useState<Required<ConnectionInput>>({
    url: item.url,
    method: item.method,
    username: item.username,
    apiKey: '',
    password: '',
  });
  const [busy, setBusy] = useState<'test' | 'save' | 'remove' | null>(null);
  const [sure, setSure] = useState(false);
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
  const remove = async () => {
    if (!sure) return setSure(true);
    setBusy('remove');
    try {
      await api('DELETE', `/connections/${item.service}`);
      setForm({ url: '', method: item.method, username: '', apiKey: '', password: '' });
      setResult(null);
      setSure(false);
      await saved();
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
      {result ? (
        <Message tone={result.ok ? 'good' : 'bad'}>{result.message}</Message>
      ) : (
        item.saved &&
        status &&
        !status.ok && (
          <Message tone="warn">
            {status.reason === 'offline'
              ? `${name} isn’t answering right now. The rest of Lookerr still works.`
              : status.message}
          </Message>
        )
      )}
      <div className="actions">
        <button type="button" className="button quiet" disabled={!!busy} onClick={() => send('test')}>
          {busy === 'test' ? 'Testing…' : 'Test'}
        </button>
        <button type="submit" className="button" disabled={!!busy}>
          {busy === 'save' ? 'Saving…' : 'Save'}
        </button>
        {removable && item.saved && (
          <button type="button" className="button danger" disabled={!!busy} onClick={remove}>
            {sure ? 'Confirm disconnect' : 'Disconnect'}
          </button>
        )}
      </div>
    </form>
  );
}
