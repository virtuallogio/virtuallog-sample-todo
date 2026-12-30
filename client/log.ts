import type { LogPayload } from '../shared/log-events';
import { getSessionId, getUserName } from './session';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogParams = {
  todoId?: string;
  title?: string;
  completed?: boolean;
  userAgent?: string;
  userName?: string;
  sessionId?: string;
  method?: string;
  path?: string;
  status?: number;
  errorMessage?: string;
  field?: string;
  reason?: string;
};

export type BrowserLogger = {
  debug: (message: string, params?: LogParams) => void;
  info: (message: string, params?: LogParams) => void;
  warn: (message: string, params?: LogParams) => void;
  error: (message: string, params?: LogParams) => void;
};

// Set in .env, see client/vite.config.ts. The key is public in the page. It has
// the INGESTION role: it can send logs, but can't read them.
const ENDPOINT = import.meta.env.VIRTUALLOG_ENDPOINT as string;
const API_KEY = import.meta.env.VIRTUALLOG_BROWSER_API_KEY as string;

if (!ENDPOINT || !API_KEY) {
  // eslint-disable-next-line no-console
  console.warn(
    '[vl] VIRTUALLOG_ENDPOINT / VIRTUALLOG_BROWSER_API_KEY not set in .env — logs will only be printed to the console, not sent to VirtualLog.',
  );
}

// HH:mm:ss.zzz in the browser's local timezone, for the console line only.
// The wire payload keeps the full ISO timestamp.
const formatTime = (iso: string): string => {
  const d = new Date(iso);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
};

// Shown as their own columns, or transport noise — kept out of the trailing
// JSON of the console line.
const CONSOLE_EXCLUDED = new Set([
  'level',
  'timestamp',
  'message',
  'sessionId',
  'userAgent',
  'app',
  'module',
]);

const emit = (level: LogLevel) => (message: string, params?: LogParams) => {
  const payload: LogPayload = {
    sessionId: getSessionId() ?? undefined,
    userName: getUserName() ?? undefined,
    ...params,
    message,
    level,
    timestamp: new Date().toISOString(),
    app: 'sample-todo',
    module: 'client',
  };

  const rest = Object.fromEntries(
    Object.entries(payload).filter(([key]) => !CONSOLE_EXCLUDED.has(key)),
  );
  // LEVEL  time  message  {remaining attributes}
  // eslint-disable-next-line no-console
  console.log(
    payload.level.toUpperCase(),
    formatTime(payload.timestamp),
    payload.message,
    Object.keys(rest).length ? JSON.stringify(rest) : '',
  );

  if (!ENDPOINT || !API_KEY) return;

  // Straight to VirtualLog, so the log arrives even when our own server doesn't
  // answer. fetch + keepalive survives page unload like sendBeacon, but can
  // carry the x-api-key header.
  fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': API_KEY,
    },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {
    /* logging must never break the app */
  });
};

const log: BrowserLogger = {
  debug: emit('debug'),
  info: emit('info'),
  warn: emit('warn'),
  error: emit('error'),
};

export default log;
