// Filters the home page's tickets by topic; every ticket is rendered on the server.
'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flipPositions, playFlip } from '@/lib/motion';

export type TicketEntry = { id: string; category: string; featured: boolean; ticket: ReactNode };

/** Matches the three-note Selected research cap for a chosen topic as well. */
const LIMIT = 3;

/**
 * "All" shows the notes picked for the home page. A topic shows that topic's first three notes in
 * notebook order. `entries` holds only notes that some choice can show; `counts` covers them all.
 */
export function SelectedResearch({
  entries,
  counts,
  total,
}: {
  entries: TicketEntry[];
  /** Notes per topic, in the order the chips appear. */
  counts: [category: string, count: number][];
  total: number;
}) {
  const [topic, setTopic] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const before = useRef<ReturnType<typeof flipPositions> | null>(null);
  const shown = (
    topic === null
      ? entries.filter((entry) => entry.featured)
      : entries.filter((entry) => entry.category === topic)
  ).slice(0, LIMIT);
  const available = topic === null ? total : (counts.find(([name]) => name === topic)?.[1] ?? 0);

  useLayoutEffect(() => {
    if (!before.current) return;
    playFlip(list.current, before.current);
    before.current = null;
  }, [topic]);
  // Marks hydration, after which the topic buttons work.
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="ticket-picker" data-ready={ready ? '' : undefined}>
      {counts.length > 1 && (
        <div className="topic-chips" role="group" aria-label="Filter by topic">
          {[null, ...counts.map(([name]) => name)].map((name) => (
            <button
              key={name === null ? 'all' : `topic:${name}`}
              type="button"
              className="topic-chip"
              aria-pressed={topic === name}
              onClick={() => {
                before.current = flipPositions(list.current);
                setTopic(name);
              }}
            >
              {name ?? 'All'}
            </button>
          ))}
        </div>
      )}
      <p className="data-label" role="status">
        Showing {shown.length} of {available} {available === 1 ? 'note' : 'notes'}
        {topic && ` in ${topic}`}
      </p>
      <ul ref={list} className="ticket-list" aria-label="Selected research">
        {shown.map((entry) => (
          <li key={entry.id} data-flip={entry.id}>
            {entry.ticket}
          </li>
        ))}
      </ul>
    </div>
  );
}
