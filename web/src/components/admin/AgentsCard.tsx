// The Agents card on Admin management: the MCP address and the agents admins have connected.
'use client';
import { useState } from 'react';
import { responseMessage } from '@/lib/admin/client-response';
import styles from './admin.module.css';

export type ConnectedAgent = {
  id: string;
  name: string;
  adminName: string;
  connectedAt: number;
  lastUsedAt: number | null;
};
type Message = { tone: 'ok' | 'error'; text: string };

/** '3 Dec 2026' in UTC with a fixed locale, so the server and browser render the same text. */
const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * `agents` is null when the list could not be read (for example before the D1 migration is
 * applied), so the rest of the page keeps working.
 */
export function AgentsCard({
  address,
  agents,
}: {
  address: string;
  agents: ConnectedAgent[] | null;
}) {
  const [connected, setConnected] = useState(agents);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>();

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setMessage({ tone: 'ok', text: 'Address copied.' });
    } catch {
      setMessage({ tone: 'error', text: 'Could not copy. Select the address instead.' });
    }
  }

  async function disconnect(agent: ConnectedAgent) {
    if (!window.confirm(`Disconnect ${agent.name}? It loses access immediately.`)) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch(`/admin/api/agents/${agent.id}/`, { method: 'DELETE' });
      if (response.ok) {
        setConnected((current) => current && current.filter((item) => item.id !== agent.id));
        setMessage({ tone: 'ok', text: `${agent.name} disconnected.` });
      } else {
        const body: unknown = await response.json().catch(() => null);
        setMessage({ tone: 'error', text: responseMessage(body, 'Please try again.') });
      }
    } catch {
      setMessage({ tone: 'error', text: 'The server is unavailable. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={`${styles.panel} ${styles.hpCard} ${styles.amCard}`}
      aria-labelledby="agents-heading"
    >
      <h2 id="agents-heading" className={styles.hpLegendTitle}>
        Agents
      </h2>
      <ul className={`${styles.rowList} ${styles.amList}`}>
        <li>
          <div className={styles.amText}>
            <strong>Server address</strong>
            <span className={styles.amMeta}>{address}</span>
          </div>
          <div className={styles.amActions}>
            <button type="button" className={styles.textLink} onClick={() => void copy()}>
              Copy<span className={styles.srOnly}> server address</span>
            </button>
          </div>
        </li>
        {connected?.map((agent) => (
          <li key={agent.id}>
            <div className={styles.amText}>
              <strong>{agent.name}</strong>
              <span className={styles.amMeta}>
                Connected by {agent.adminName} on {day.format(agent.connectedAt)},{' '}
                {agent.lastUsedAt ? `last used ${day.format(agent.lastUsedAt)}` : 'not used yet'}
              </span>
            </div>
            <div className={styles.amActions}>
              <button
                type="button"
                className={styles.dangerLink}
                disabled={busy}
                onClick={() => void disconnect(agent)}
              >
                Disconnect<span className={styles.srOnly}> {agent.name}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!connected && (
        <p className={styles.hpNote}>
          Connected agents could not be loaded. The database may need its latest update.
        </p>
      )}
      {/* Both regions stay mounted so a new message is announced when it appears. */}
      <div role="status">
        {message?.tone === 'ok' && <p className={styles.amMessage}>{message.text}</p>}
      </div>
      <div role="alert">
        {message?.tone === 'error' && <p className={styles.amMessage}>{message.text}</p>}
      </div>
      <p className={styles.amFoot}>
        Add this address as an MCP server in Claude, Cursor or another agent. Only an admin can
        approve it, and it can then edit notes and the homepage.
      </p>
    </section>
  );
}
