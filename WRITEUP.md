# GoStudio · Product decisions

## Who needs it?

A creator preparing a campaign may know the mood they want before they know the medium or model. They need a way to describe a direction, compare outputs and refine a promising result. A blank prompt can stall that first step. A silent wait can prompt a second paid submission. A single success banner can hide a useful image when a later video operation fails.

## V1 and the first session

- Three editable starting points demonstrate how to describe subject, lighting and motion. The user can change the draft before spending anything. One conversation holds the brief, follow-ups and playable results. The agent chooses tools. This keeps the interface small at the cost of direct control over model selection and generation parameters.

- The interface measures elapsed time because it cannot predict completion. It disables duplicate sends while waiting. A clarification gets a dedicated form so an answer can resume the existing response. Approval requires a deliberate choice. Available media remains visible even when the overall task stops early. A file marked final reflects the agent’s selection. Other files may be intermediate work.

## Engineering trade-offs

A loopback server isolates the SDK and credentials. A small browser module uses native forms and media playback. A single HTTP request waits for each SDK call, which reduces state management but leaves long jobs vulnerable to timeouts. A lost acknowledgement can be retried with the same command key while the page remains open. Reloading loses that protection. Closing a tab cannot guarantee that billing stops.

## V2 in priority order

1. **Protect work and spend.** Save accepted response IDs and command keys per authenticated user. Restore interrupted sessions, show current server state and offer cancellation. Add budget limits before opening access to a team.
2. **Validate the conversation.** Exercise real question, approval and partial-failure fixtures with permission. Test keyboard and mobile flows, then add streamed snapshots for longer jobs.
3. **Make comparison easier.** Let creators pin a specific artifact for refinement, recover expired previews where possible and compare versions side by side.

Measure time to first usable result, unanswered clarifications and duplicate submissions after interruptions. These measures would help decide whether recovery or prompt guidance needs more work.

## What the review established

The installed alpha exposes artifacts and pending inputs through getters. A local test with a synthetic response showed that serializing the SDK object directly dropped the artifact list. The server now sends an explicit projection. A second test exercises the difference between answering an existing response and starting a follow-up. These checks establish the local data flow. Real generation quality, latency and cost remain unknown.
