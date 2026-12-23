# Day 28 · North Pole Commons

Build together at /day/28/. A 20×20 island fits 400 editable cells. The tree above it is scenery. Tap a building to inspect, move or remove it. Tap snow or open Build to place something. Drag to pan. History steps through the last 60 edits by reversing the saved changes. Open Guide for the source walkthrough.

## Verification

Run npm test and npm run test:integration on the isolated local hub. The local check plants a pine, verifies duplicate approval and wallet reconciliation, then revokes the pairing. Pulse records named village and MCP actions, excludes background polls and counts West requests once with the Central hop.

## Design with AI

Surprise me generates a layout in the browser using empty snow, nearby paths, the current balance and tile allowance. It needs no assistant. Design with AI copies the map, catalog prices, current Santa Bucks balance and remaining tile edits without identity, credentials or pairing codes. The assistant asks what you would like to build and waits for your typed or dictated reply before returning one design. Paste the block between BEGIN VILLAGE and END VILLAGE to preview it. Only catalog placements are accepted. The browser parses names, integer coordinates and optional colors, then requests a normal server preview. Review and approve in the village. The map is a snapshot, so a competing edit can require a new design.

## Optional live MCP connection

Add the site's /day/28/mcp URL as a Streamable HTTP connector with no sign-in. A cloud client needs public HTTPS and permission to use custom tools. Select Design with AI → Connect via MCP, copy the full starter prompt and paste it into a fresh trusted chat. It asks the assistant to ask one question and preview a design based on your answer. Keep the prompt private. The code is never passed in a chat URL. The code gives one hour of access to the wallet summary and proposals. Disconnect revokes it and clears any agent preview. The player must approve in the village. Never share the browser wallet key.

Harper supports [native models](https://docs.harper.fast/reference/v5/models/overview) and [native MCP](https://docs.harper.fast/reference/v5/mcp/overview). The hub never makes an inference request or stores a model key. A dedicated Harper Resource implements the stateless JSON response subset of MCP with nine tools. This keeps the shared hub's instance-wide MCP configuration unchanged. No operations, arbitrary resources, model keys or minting tools are exposed. Browser polling checks for new proposals and commits every three seconds. The browser can continue manually without connecting a model.

## Optional direct API request

Design with AI → Use API key makes one direct request from the browser to Anthropic Messages (Claude Haiku 4.5) or OpenAI Responses (GPT-4.1 mini). It sends the description, map, catalog, balance and tile allowance, and puts the key only in a provider authentication header. No automatic retries. Only Day 28 HTML allows these two provider endpoints. The app clears the key on submission, provider change, tab change or dialog close. Browser extensions and compromised clients can still access entered secrets. Use a limited key on a trusted device. Provider billing and data handling apply even if the proposal is discarded. Output goes through the same placement parser, server validation and player approval as pasted designs.

## Boundaries

- Day 15 issues the HTTP-only Christmas wallet cookie. A new wallet starts with 100 Santa Bucks. Chimney Drop at /day/19/ earns one SB per 100 points. Day 28 never credits a wallet. It uses the server-side Day 15 balance in integer cents, locks the wallet on approval, then debits one cumulative balanced journal entry alongside the village update. Multiple anonymous browser profiles can bypass personal limits.
- A single active preview lasts 15 minutes. The server recalculates cost and footprint and checks version, balance, edit allowance and protection under the writer lock. A stale preview requires a new quote. Retrying the latest approval returns its receipt.
- Wallets share a rolling 80-tile allowance across clients. Moves charge both footprints. Other players must wait 12 hours after construction or a move. A further shared 80-tile daily rolling limit covers moving or removing others' original footprints, including starter assets. Each wallet may submit 20 AI previews per rolling hour. The pairing secret is stored as a digest. Revocation cancels outstanding agent proposals.
- Local or Central owns one private advent_day28.CommonsState row. West forwards once and fails closed on outage. This bounds the demo to 500 wallets, 24 recent bank entries per wallet and 60 world revisions. Wallets inactive for over 30 days can be reclaimed on registration. Cookie loss loses access. Reclaiming inactive village profiles leaves the shared wallet intact. Large concurrent audiences, multi-region failover and commercial accounting are outside this demo.
