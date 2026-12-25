# GoStudio

A local, single-user JavaScript creative chat. The browser talks to a loopback Node server. Only the server imports fal. The three illustrated examples are CSS prompt starters. Choosing one edits the draft and never starts a job.

## Setup and run

1. Use Node.js 22.22.0 or newer with npm. From this folder, run `npm install` when installation is authorized. The only direct dependency is `@fal-ai/client@1.11.0-alpha.4`, pinned to the official quickstart. No build step.
2. For live use, supply **FAL_KEY** with the AGENT permission preset through the server process environment. This is the only environment variable needed. No .env loader is included. Keep secrets out of source files, browser code and git.
3. Run `npm start` and open **http://127.0.0.1:3210**. Use this exact host. Ctrl+C stops the server. The page also loads without the SDK or key via `node server.js`. Without configuration, sending shows an error.
4. Live sends and approvals can cost money. Enter sends, Shift+Enter adds a line. Retry request replays the same body and idempotency key. Run again starts a separate potentially billable turn. New chat clears local state and does not cancel remote work.

## V1

- Responsive chat, editable starters, elapsed waiting time, one active request and conversation follow-ups.
- One pending request at a time, grouped option and text answers, explicit supported approval decisions.
- Inline HTTPS image and video files, final markers, original links, partial results, missing previews and error recovery.

## V2

- Persist response IDs and commands securely, recover after refresh, stream progress and add cancellation.
- Test alpha payloads against real fixtures, support richer approvals and plans, refresh expiring file links.
- Before shared hosting add authentication, per-user ownership checks, quotas and spending controls.

## Verification

Run `node --test` with no installation, key or network. Tests mock SDK method calls and response shapes. They cover continuation, replay options, pause and resume, partial media, operation failures and transport errors. No live integration, browser automation, accessibility audit or billing tests. The alpha's nested prompt and file fields are assumptions based on the guides, not validated against an installed package. Unsupported prompts require starting over. The app keeps no durable history. A manual Chrome check without a key verified the initial layout, starter selection, missing-key error and New chat reset.

## Official references

[Quickstart](https://fal.ai/docs/documentation/agent/sdk/quickstart) · [Responses and recovery](https://fal.ai/docs/documentation/agent/sdk/responses) · [Questions and approvals](https://fal.ai/docs/documentation/agent/sdk/inputs) · [Media and costs](https://fal.ai/docs/documentation/agent/sdk/media)

See [Product write-up](WRITEUP.md).
