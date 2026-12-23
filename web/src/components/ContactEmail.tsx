// The contact row for email: opens the visitor's mail app and copies the address as well.
'use client';

import { useEffect, useRef, useState } from 'react';
import { contactEmailHref } from '@/lib/profile-sections';

const NOTICE_MS = 4000;

/**
 * It stays a real mailto link, so it works without JavaScript and keeps the saved subject.
 * Copying covers visitors with no mail app set up. If the browser refuses the clipboard, the
 * notice shows the address instead, so the visitor always ends up with something usable.
 */
export function ContactEmail({
  address,
  subject,
  label,
}: {
  address: string;
  subject: string;
  label: string;
}) {
  const [notice, setNotice] = useState('');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function announce(message: string) {
    window.clearTimeout(timer.current);
    setNotice(message);
    timer.current = window.setTimeout(() => setNotice(''), NOTICE_MS);
  }

  return (
    <>
      <a
        href={contactEmailHref(address, subject)}
        onClick={() => {
          // navigator.clipboard is undefined on plain-HTTP pages.
          void Promise.resolve()
            .then(() => navigator.clipboard.writeText(address))
            .then(
              () => announce('Email address copied'),
              () => announce(`Email: ${address}`),
            );
        }}
      >
        <span>
          {label} <small>copies {address}</small>
        </span>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
          <rect
            x="5.5"
            y="5.5"
            width="9"
            height="9"
            rx="1.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M3.5 11.5V4.5C3.5 3.9 3.9 3.5 4.5 3.5H11.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </a>
      <span className="contact-notice" role="status">
        {notice && <span>{notice}</span>}
      </span>
    </>
  );
}
