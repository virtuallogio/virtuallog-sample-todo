# virtuallog-sample-todo

A minimal Todo application that demonstrates **how to send structured logs to [VirtualLog](https://virtuallog.io) and monitor a running application end-to-end** — from browser interactions to server-side request handling.

It is intentionally tiny: one feature (todos), one log shape, two logger implementations (browser + Node). The point is to show the wiring, not the product.

- **Server**: Node.js + Express. Every request and business event emits a structured log.
- **Browser**: React + Vite. Every user action emits a structured log.
- **Shared types**: a single `LogPayload` type in `shared/log-events.ts` keeps the log shape consistent across the wire.

There is no hosted version yet: clone it and run it locally in a couple of minutes, see below.

## What you'll see in VirtualLog

Open the app, click around — every action emits a log tagged with your `userName` and `sessionId`. In your VirtualLog dashboard you can:

- Filter by `sessionId` to see one user's full session in isolation
- Filter by `message` (e.g. `Todo created`, `API error`) to spot patterns
- Chart errors over time and count requests
- Drill from a client click into the matching server request (same `sessionId`)

## Run it locally

Requires Node 20+.

### 1. Clone

```bash
git clone https://github.com/virtuallogio/virtuallog-sample-todo.git
cd virtuallog-sample-todo
npm install
```

### 2. Connect it to your own VirtualLog (`.env`)

The sample sends its logs to **your own VirtualLog install**. There is no shared server to test against. If you don't have an install yet, follow [Getting started](https://virtuallog.io/getting-started), then create two API keys with the `INGESTION` role under **Settings → API Keys**: one for the server, one for the browser. You need VirtualLog 1.1.2 or later; older installs refuse logs from a browser.

```bash
cp .env.example .env
```

Fill in the three values. `<Endpoint>` is the `Endpoint` output of your CloudFormation stack:

```bash
VIRTUALLOG_ENDPOINT=<Endpoint>/logs
VIRTUALLOG_API_KEY=<ingestion_key_for_the_server>
VIRTUALLOG_BROWSER_API_KEY=<ingestion_key_for_the_browser>
```

The app needs the `.env` file to start, but the values can stay empty: the logs are then printed to the console only. `.env` is gitignored. Identity (`userName` / `sessionId`) is **not** here: you enter it on the login screen (step 4).

> **The browser sends its logs straight to VirtualLog.** They arrive even when the sample's own server doesn't answer, and that is when you need them most. The price is that the address and the browser's key are in the page, where anyone can read them. A key with the `INGESTION` role can send logs but can't read them, so never put another role there. If someone sends false logs with it, delete it and create a new one: the server has its own and keeps logging. If the browsers can't reach your VirtualLog, or the key must stay private, send the browser's logs through your own server instead.

### 3. Build and run

**Dev mode** — server (3000) + client (5173) with hot reload and API proxy:

```bash
npm run dev
```

**Production-style single-server run**:

```bash
npm run build
npm start       # http://localhost:3000 serves both the React build and the API
```

### 4. Identify yourself

Open the app — a login screen blocks the UI until you set who you are. Two fields:

| Field                  | Notes                                                                                      |
|------------------------|--------------------------------------------------------------------------------------------|
| **User Name**          | Any label that identifies who is using the app.                                            |
| **Browser Session ID** | Paste your `browserSessionId` from VirtualLog to correlate, or click **Generate** for a random 16-char ID. Groups all logs from this browser into one session. |

Both values are kept in memory only, so a page reload asks for them again and every tab can be a different user. Both loggers add them to every log: the browser from memory, the server from the login session. Click **Enter app** to start.

### 5. Open VirtualLog and navigate the logs

In your VirtualLog dashboard:

1. Filter by the `sessionId` you generated to see only your session.
2. Add the `userName` field to a column for quick scanning.
3. Use the playground buttons in the app (**Trigger server error**, **Trigger client error**) to populate the dashboard quickly.
4. Click any log to see the full payload, including the fields attached to that event.

## How the logging works

`shared/log-events.ts` defines a single flat `LogPayload`. `message` is a free-form label you pass straight from the call site — nothing to pre-register — and you attach any extra context as additional fields:

```ts
export type LogPayload = {
  level: 'debug' | 'info' | 'warn' | 'error';
  timestamp: string;
  app: string;
  module: 'server' | 'client';
  message: string;
  sessionId?: string;
  userName?: string;
  [key: string]: unknown;
};
```

Both `server/log.ts` and `client/log.ts` take a message and an optional object with extra fields, and fill in the wrapper fields and the identity: the browser reads it from `client/session.ts`, the server from the request context (`server/context.ts`), which comes from the login session. A page can write any name in its logs, so let the server log whatever has to be certain:

```ts
log.info('Todo created', { todoId, title });
log.warn('Validation failed', { field: 'title', reason: 'empty' });
log.error('API error', { method, path, status, errorMessage });
```

The text of an error goes in `errorMessage`, not in `error`. A field needs the same type in every log: once an application has sent `error` as an object, VirtualLog refuses the logs where it is a text.

In the browser console each line prints as `LEVEL  time  message  {…remaining fields}`. Both loggers POST the full `LogPayload` to VirtualLog with the `x-api-key` header.

## Project layout

```
shared/log-events.ts       LogPayload: the one shape every log line follows
server/server.ts           Express app: login, request log, static + API
server/routes.ts           Todo CRUD + /api/todos/_demo/error
server/sessions.ts         In-memory sessions: access token -> userName + sessionId
server/context.ts          Request context that carries the identity to the logger
server/db.ts               In-memory store
server/log.ts              Server-side logger: prints to stdout and POSTs to VirtualLog
client/main.tsx            React entry
client/App.tsx             LoginGate (identity) + Todo UI + Playground
client/api.ts              Fetch wrapper: sends the access token, logs API errors
                           and a server that doesn't answer
client/session.ts          Identity kept in memory (userName + sessionId + token)
client/log.ts              Browser logger: prints to the console and POSTs
                           straight to VirtualLog
client/vite.config.ts      Puts the address and the browser's key in the page
```

## Playground

Three buttons in the UI to populate VirtualLog quickly:

- **Trigger server error** — calls `POST /api/todos/_demo/error` which returns 500 and logs `Simulated server error`.
- **Trigger client error** — emits a client-side `Simulated client error` log.
- **Make the next save fail** — the next todo you add is not saved, as if the database had timed out. The app only shows "Could not save"; the cause is in the `Todo not saved` log.

To see why the browser logs on its own, run the production-style server, open the app, stop the server and add a todo. `Server not reachable` appears in VirtualLog, sent by the browser. The stopped server could not have logged it.

## License

[MIT](LICENSE). It covers this sample only: VirtualLog itself is a separate, closed-source product.
