# GoStudio

A local, single-user JavaScript creative chat. The browser talks to a loopback Node server. Only the server imports fal. The three illustrated examples are CSS prompt starters. Choosing one edits the draft and never starts a job.

## V1

- Responsive chat, editable starters, elapsed waiting time, one active request and conversation follow-ups.
- One pending request at a time, grouped option and text answers, explicit supported approval decisions.
- Inline HTTPS image and video files, final markers, original links, partial results, missing previews and error recovery.

## V2 in priority order

1. Recover interrupted work. Persist commands and accepted response IDs per user so a refresh can resume observation without starting another paid job. Add authentication, ownership checks and spending limits before any shared deployment.
2. Validate the alpha integration with authorized fixtures and keyboard, screen reader and mobile testing. Add cancellation and streamed updates to help users manage long waits.
3. Support explicit artifact selection, comparison and renewed file links so creators can refine a specific result after a link expires.

## Setup and run

1. Use Node.js 22.22.0 or newer with npm. From this folder, run `npm install` for a clean checkout when installation is authorized. The only direct dependency is `@fal-ai/client@1.11.0-alpha.4`, pinned to the official quickstart. No build step.
2. For live use, supply **FAL_KEY** with the AGENT permission preset through the server process environment. This is the only environment variable needed. No .env loader is included. Keep secrets out of source files, browser code and git.
3. Run `npm start` and open **http://127.0.0.1:3210**. Use this exact host. Ctrl+C stops the server. The page also loads without the SDK or key via `node server.js`. Without configuration, sending shows an error.
4. Live sends and approvals can cost money. Enter sends, Shift+Enter adds a line. Retry request replays the same body and idempotency key. Run again starts a separate potentially billable turn. New chat clears local state and does not cancel remote work.

## Verification and limits

Run `node --test`. Tests use injected agents and ephemeral loopback HTTP servers. They cover continuation, pending answers, approval restrictions, conflicts, safe replay, media filtering, partial failures, error sanitization, static routes, origin checks and input limits. An optional test exercises the pinned SDK’s internal response helper on synthetic data and skips when absent. No credentials or external requests are required.

The adapter was checked against the installed alpha declarations. Live runs, billing, actual generated files, browser automation and assistive technology are unverified by this suite. For a manual check without generation, start without a key, tab to a starter, edit its draft, send and check the offline message and reset. At narrow widths verify all controls remain visible.

This is a single-user loopback app. Origin checks do not authenticate local processes. Do not expose it through a proxy. The browser holds the transcript in memory. The server retains up to 100 recent input requests and submitted answer bodies in memory for validation and replay. A restart or eviction can invalidate an outstanding answer. Only the first pending request is presented per snapshot. Expiring links and unsupported request formats may require a new turn. The server waits up to five minutes per SDK helper. A timeout does not cancel generation.

## Official references

[Quickstart](https://fal.ai/docs/documentation/agent/sdk/quickstart) · [Responses and recovery](https://fal.ai/docs/documentation/agent/sdk/responses) · [Questions and approvals](https://fal.ai/docs/documentation/agent/sdk/inputs) · [Media and costs](https://fal.ai/docs/documentation/agent/sdk/media)

[Errors and troubleshooting](https://fal.ai/docs/documentation/agent/sdk/errors)

See [Product write-up](WRITEUP.md).
