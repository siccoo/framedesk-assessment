# FrameDesk: Content Management

A content management interface for a fictional media SaaS, built for the Circo Senior Frontend Engineer assessment.
It covers two workspaces, role-based permissions and a mocked GraphQL backend. It also handles four production failure scenarios, and you can reproduce each one from the UI.

**Live preview:** https://framedesk-ivory.vercel.app

**Stack:** React 18, TypeScript (strict), Apollo Client 3, GraphQL (schema executed in the browser with `@graphql-tools/schema`), React Router 6, CSS Modules, Vitest with Testing Library.

---

## Getting started

Requires Node 18+ (developed on Node 22).

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 26 tests, ~20s
npm run typecheck
npm run build && npm run preview
```

No backend is needed. The GraphQL server runs in the browser (see [Mock backend](#mock-backend)).

### Deploying a preview

The build output is static files. `vercel.json` and `public/_redirects` (Netlify) send every route to `index.html` so deep links work.

- **Vercel:** `npx vercel` (framework preset "Vite").
- **Netlify:** build command `npm run build`, publish directory `dist`.

Set `VITE_SCENARIO_LAB=false` to build without the Scenario Lab panel.

---

## Reproducing the failure scenarios

Open the app and click **Scenario Lab** (bottom-right). Each scenario has a **Set up** button that resets the relevant data, sets the role, turns on the fault and opens the right page. The numbered steps are shown in the panel. The **Server log** at the bottom shows every request, commit, rejection and dropped response.

| | Scenario | What to do | What you should see |
|---|---|---|---|
| **A** | Workspace switch while a request is pending | Set up A, click **Northwind News** (its content takes 3s), then click **Lumen Studios** before it loads. | Only Lumen content. The log shows `WorkspaceContent [Northwind News] response arrived after the client moved on — discarded`. |
| **B** | Permissions change while a page is open | Set up B, click **Downgrade to Editor silently**, then click **Publish**. | The server rejects with `FORBIDDEN`. An inline error explains why, permissions are refetched, the role badge becomes *Editor*, Publish is disabled with a reason, and the status stays *Draft*. No reload. |
| **C** | Server commits but the client times out | Set up C, click **Publish**. | The button shows *Confirming…*, then the item is shown as *Published* with "Confirmed with the server after a connection problem". The log shows one commit. |
| C′ | …and the client can't verify | As C, but turn on **Offline** right after clicking Publish. Then turn it off and click **Check status** or **Retry publish**. | *Status unconfirmed* (never a guessed state). A retry reuses the idempotency key, so the log shows `duplicate key, returning original result`. |
| **D** | Publishing a processing video | Set up D. Optionally turn on **Bypass client-side checks** and click Publish. Then click **Finish processing**. | Publish is disabled with *"still processing (62%)"*. With the bypass on, the server rejects with `CONTENT_NOT_READY`. After processing finishes, polling picks it up and Publish becomes available. |

Other toggles: **Fail next content list request** (error state and retry), **Degraded media service** (partial GraphQL responses: some thumbnails come back `null` with an error and the page shows a warning), latency presets, and a role switcher with or without notifying the app.

You can also run every scenario as an automated test (see [Testing](#testing)).

---

## Architecture

```
src/
  app/                 Providers and routes (composition only)
  apollo/              Client factory, cache policies, cache invalidation helpers
  graphql/             Schema (SDL), typed operations and fragments, TS types
  mocks/               Mock backend: data, resolvers (authorisation), fault-injecting link
  features/
    workspaces/        Shell, workspace scoping (WorkspaceContext)
    permissions/       usePermissions, role-change notifications
    content/
      list/            Library page, filters, table
      detail/          Detail page, metadata form, publish panel
      publishing/      Publish/unpublish state machine and pending-action store
      components/      Content-specific presentational pieces (badges, thumbnail)
      eligibility.ts   Pure "can this be published, and if not why" rules
    scenarios/         Scenario Lab (demo tooling, isolated from product code)
  components/          Generic UI kit (Button, Badge, Banner, StateView, Toast, Icon)
  lib/                 Error classification, formatting, small hooks
  test/                Test harness and scenario integration tests
```

Dependencies only point downward: `features → components/lib/graphql`. Product code never imports from `mocks/` (except a read-only demo flag through context), so you can replace the mock with a real `HttpLink` in `main.tsx` without touching features.

### Key decisions

**1. The URL is the source of truth for the workspace.** Every route is `/w/:workspaceId/...` and filters live in the query string. Deep links, reloads and back/forward always land in the right workspace, and there is no global "current workspace" state that can drift out of sync with what's on screen.

**2. Workspace isolation in layers (Scenario A).**
- *Unmount on switch:* everything under a workspace renders inside a subtree keyed by `workspaceId`. Switching unmounts it, including local state, form drafts and query subscriptions, rather than re-rendering it with new props.
- *Variable-scoped results:* Apollo only delivers results that match the current variables. When a late response arrives after its subscriber is gone, it's dropped (the mock link logs this).
- *Cache keys:* `ContentItem` is keyed by `(workspaceId, id)` and `WorkspacePermissions` by `workspaceId`, so tenants can't collide in the normalised cache even if IDs are only unique per workspace.
- *Render guard:* pages only render a connection or permissions whose `workspaceId` matches the route. It's cheap defence in depth.
- The tests caught one real bug here: the role-change notifier lived outside the keyed subtree and announced "role changed" when the user switched workspace.

**3. Server state vs. local UI state.**
- *Server state* lives only in the Apollo cache. Lists use `cache-and-network` (instant from cache, then revalidated). The detail page polls only while media is processing.
- *URL state* holds the workspace, the selected item and the filters.
- *Local UI state* (form drafts, open panels) lives in components.
- *Pending/uncertain status changes* live in a small external store (`PendingActionStore`), not the cache. "Publishing…" and "unconfirmed" aren't facts the server has told us, so they shouldn't be written into server state. They also need to outlive the detail page: if you go back to the list mid-publish, the row still shows *Publishing…*.

**4. Cache consistency after mutations.** Mutations return the full updated item, so normalisation updates it everywhere instantly. Normalisation can't fix *list membership and order*: a published item must leave a "Draft" list, and a renamed item may stop matching a search. So after every content mutation, `invalidateWorkspaceContentLists` deletes the cached list results for that workspace only. Active lists refetch, inactive ones refetch when next shown. I chose this over re-implementing server-side filtering and sorting in cache `update` functions: it's correct by construction and cheap at this scale. With large paginated lists I'd switch to targeted `cache.modify` updates.

**5. Permissions are UX, not security (Task 2, Scenario B).**
- The role → capability matrix exists **only in the backend** (`ROLE_CAPABILITIES`). The client reads capabilities (`canPublish`, …) and never branches on role names.
- The client denies everything until the server has answered for the current workspace.
- Freshness comes from four sources: `cache-and-network` on mount, 15s polling, refetch on window focus, and an immediate refetch whenever a mutation returns `FORBIDDEN`. A real backend could add a subscription or push for instant updates; the Lab's "Notify the app immediately" toggle simulates that.
- Every mutation is re-authorised by the resolvers. The **Bypass client-side checks** toggle exists to prove the server rejects what the client allows.
- When the role changes mid-edit, the form locks but keeps the user's draft visible instead of discarding it.

**6. Uncertain mutation outcomes (Scenario C).** A transport error on a mutation means *unknown*, not *failed*. `useStatusAction` is a small state machine:

```
submitting ──ok──────────────────────────────▶ done
    │ GraphQL error (FORBIDDEN, NOT_READY…) ──▶ explain + refresh relevant state
    │ network error
    ▼
verifying (re-read item from server, network-only)
    ├─ in target state ──────────────────────▶ done ("confirmed after connection problem")
    ├─ not in target state ──────────────────▶ not-applied (offer retry)
    └─ can't reach server ───────────────────▶ unconfirmed (Check status / Retry)
```

- It never auto-retries and never shows a guessed final state. Badges show *Confirming…* or *Status unconfirmed*.
- Each publish/unpublish carries an **idempotency key**, and retries of the same action reuse it. The server replays the original result instead of executing twice, so even a "blind" retry is safe.
- Metadata edits use **optimistic concurrency** (`expectedVersion`). A stale or duplicate save returns `CONFLICT` instead of overwriting, and the form offers "Load latest".

**7. Processing (Scenario D).** `eligibility.ts` is a pure function that mirrors the server rules so the UI can explain them *before* the user tries (disabled button plus an `aria-describedby` reason). The server still enforces `CONTENT_NOT_READY`. The detail page polls every 2s only while the item is processing.

**8. Errors and partial responses.**
- Queries use `errorPolicy: 'all'`, so a field-level failure (degraded thumbnails) still renders the data with a warning and per-item placeholders.
- Mutations use `errorPolicy: 'none'`, so failures must be handled explicitly.
- `classifyError` maps everything to a small set of kinds (`FORBIDDEN`, `CONFLICT`, `NETWORK`, …) with an `outcomeUncertain` flag. It's the single place where error semantics live.
- Lists distinguish "never loaded" (error state with retry) from "loaded, but the refresh failed" (stale-data banner).

### Mock backend

- `MockServer` holds in-memory data, roles per workspace, idempotency records and fault settings. Data is deterministic: fixed seed and an injectable clock.
- Resolvers implement real authorisation and validation and return GraphQL errors with stable `extensions.code`s.
- `createMockLink` is a terminating Apollo link. It executes operations against the schema with latency, serialises responses like HTTP, and injects faults (offline, 503, commit-then-timeout).
- Like a real server, it does **not** cancel work when the client unsubscribes. Late responses are produced and then dropped, which keeps Scenario A honest.

### Accessibility

- Semantic table on desktop. The same DOM reflows to cards on mobile, so there's one tab stop per row (stretched link).
- Labelled native form controls and a skip link. Focus moves to the page heading on navigation.
- `role="alert"` for errors and polite live regions for toasts and result counts.
- Disabled actions have `aria-describedby` reasons. Processing uses `role="progressbar"`.
- The Scenario Lab closes on Escape and returns focus. Visible focus rings, and `prefers-reduced-motion` / `prefers-color-scheme` are respected.

---

## Testing

The integration tests render the **real app**: routes, Apollo cache, mock link and resolvers. Only latency is shortened and nothing is module-mocked. Each test gets a fresh server and client.

| File | Covers |
|---|---|
| `test/scenarios/workspaceIsolation.test.tsx` | **A**: late response from previous workspace never rendered; per-workspace permissions; no false "role changed" on switch |
| `test/scenarios/permissionChange.test.tsx` | **B**: silent downgrade → server rejection → UI adapts, nothing published; edit form locks but keeps the draft |
| `test/scenarios/uncertainOutcome.test.tsx` | **C**: timeout after commit → verified, sent exactly once; unverifiable → "unconfirmed" → retry deduplicated by idempotency key |
| `test/scenarios/processing.test.tsx` | **D**: disabled with reason; server rejects when client guard bypassed; becomes publishable via polling |
| `test/scenarios/listConsistency.test.tsx` | Cache invalidation of filtered lists, partial responses, error and retry, server-side search |
| `mocks/resolvers.test.ts` | Backend authorisation, cross-workspace access, idempotency, version conflicts, partial data |
| `features/content/eligibility.test.ts` | Publish eligibility rules |

---

## Trade-offs and not completed within the timebox

- **Types are hand-written** (`graphql/types.ts`) instead of generated. With a real API I'd add GraphQL Code Generator using the same SDL.
- **No pagination.** Datasets are small. For large libraries I'd use cursor pagination with a `keyArgs: ['workspaceId', 'filter']` field policy and `merge`.
- **Pessimistic updates by design.** Publishing waits for the server because the brief stresses never showing an incorrect final state. Metadata edits are also pessimistic (it's an explicit form save). Optimistic updates with rollback would be a reasonable next step for low-risk fields.
- **Permission changes are detected by polling, focus and rejection**, not pushed. A production system would add a subscription.
- Not implemented: unsaved-changes navigation guard, confirmation dialog for unpublish, bulk actions, browser end-to-end and visual regression tests (the integration tests run in jsdom), and a lint config.
- The Scenario Lab ships in the build for review convenience (disable with `VITE_SCENARIO_LAB=false`).
- **Deployed preview:** https://framedesk-ivory.vercel.app. The mock backend runs in each visitor's browser, so state resets on reload and is never shared between reviewers.

## AI-assisted development disclosure

I used AI for this one, since the brief allows it. I gave the full brief to Claude Code and it wrote most of the project: the app itself, the mock GraphQL backend, the tests and this README. It also came up with the architecture I've described above.

My part was steering it, formatting the code with Prettier, putting the repo on GitHub and getting the Vercel deployment set up (I had Claude handle the deploy and the GitHub connection).

To make sure it all works, I had Claude run the full test suite (all 26 tests pass) and go through scenarios A–D in a browser on the live site.
