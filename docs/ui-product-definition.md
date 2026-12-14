# Kulprits UI: product definition (v0.1)

Source: `src/main/resources/static/openapi.yaml`, `SeatRoutes.kt`, `ScopeRules.kt` and the event classes of the backend.
Endpoints, auth, scopes, payloads, event types and event audiences come from the spec and code. Which roles receive which
event types on the stream is confirmed: `InvestigationEventFeed` filters with `isVisibleTo(role)`. Layout and UX are proposals.
The open and closed gaps, and the decisions behind them, are tracked in `docs/ui-gaps-and-frontend-plan.md`.
The look, sound, layout and device behavior of the three views are in `docs/ui-views-and-experience.md`.

## 1. Product summary

Kulprits is a cooperative detective game. A **Lead** (a signed-in, registered user who owns a purchased case) runs an investigation. A shared **Display** (TV or laptop) shows the public game state. **Detectives** (friends on phones) join with a code and follow along.

The UI is a browser SPA with three experiences:

| Experience | Who | Typical device |
|---|---|---|
| **Lead** | Signed-in owner of the case | Phone or tablet, the game master |
| **Display** | Anonymous screen | TV or large monitor |
| **Detective** | Anonymous guest | Phone |

All live updates arrive over one Server-Sent Events (SSE) stream per seat. Everything else is plain JSON over HTTPS.

## 2. Authentication model

There are two credentials. Each endpoint accepts exactly one.

| Credential | Held by | Used for |
|---|---|---|
| **Bearer access token** (Auth0 JWT, with a `permissions` claim) | Lead only | Commands and owner-only reads |
| **Seat cookie** `part-<investigationId>` (HttpOnly, Secure, SameSite=Lax, 24h) | Lead, Display, Detective | Reading the live game: stream, phone, evidences, characters, board |

Consequences for the UI:

1. **The Lead uses both credentials.**
   - Bearer: start the investigation, issue invite codes, reveal hints, unlock stages, accuse, add, edit or remove board notes, abandon, remove members.
   - Cookie: read the stream, phone, evidences, characters, board and the list of members.
   - The seat cookie comes from `POST .../members/lead`, which must be called once per browser, after the Bearer sign-in.
2. **Display and Detective have no account.** They join with a code and get a cookie.
   - Display uses the 8-digit display code.
   - Detective uses a 10-minute invite code.
   - Neither ever sees a Bearer token.
3. **The cookie is HttpOnly.** JavaScript cannot read it, and there is no "who am I" endpoint. The UI keeps the seat it got from the register response (`memberId`, `role`, `investigationId`, and the detective's `name`) in browser storage. It learns the cookie is dead only when a seat call returns `401`.
4. **Every request must send credentials.**
   - Use `fetch(..., { credentials: 'include' })` and `new EventSource(url, { withCredentials: true })`.
   - The frontend and the API must share a registrable domain (`SameSite=Lax`).
   - Locally the backend runs with `COOKIE_SECURE=false` and the allowed origin is `http://localhost:5173`.
5. **One cookie per investigation per browser.** Registering a second seat of the same investigation in the same browser replaces the first.
   - Lead and Display of the same investigation must be on different browsers or devices.
   - The UI should warn about this when the Lead is also asked to open the display.
6. **The `Authorization` header is ignored on seat routes.** The cookie is ignored on Bearer routes.
7. **Auth0 sign-in (Lead).**
   - The SPA uses Authorization Code with PKCE, with the API audience (`JWT_AUDIENCE`).
   - After every sign-in it calls `POST /v1/api/users` with the access token and the ID token in the `X-Id-Token` header.
   - The ID token must have a verified email, otherwise the call returns `400 MISSING_EMAIL`.
8. **Never put codes or tokens in logs or analytics.** Treat the display code and the invite code as secrets.

## 3. Lead scopes (token `permissions` claim)

A missing scope returns `403 FORBIDDEN`. Hide or disable the matching UI when the scope is absent.

| Scope | Operation |
|---|---|
| `cases:search` | list my cases |
| `investigations:create` | start an investigation |
| `investigations:issue-invite-code` | issue an invite code |
| `investigations:reveal-hint` | reveal a hint |
| `investigations:reveal-solution` | reveal the stage solution |
| `investigations:unlock-next-stage` | unlock the next stage |
| `investigations:solve` | accuse the culprit |
| `investigations:abandon` | abandon the investigation |
| `members:register-lead` | take the lead seat |
| `members:remove` | remove a member |
| `board:add-note` | add a board note |
| `board:edit-note` | edit a board note |
| `board:remove-note` | remove a board note |

`registerUser` needs only a valid token.

## 4. Endpoint catalogue

All paths are under `/v1/api`. Errors share the shape `{timestamp, code, error}`; branch on `code`.

### 4.1 Signed-in (Bearer), Lead

| Operation | Method and path | Notes |
|---|---|---|
| Register user | `POST /users` | Header `X-Id-Token`. Returns `{id, email, givenName?, surname?}`. Call after every sign-in. |
| List my cases | `GET /cases` | `[{id, caseReference, title, purchasedAt, coverUrl}]`, newest first. `coverUrl` is signed and expires after 4 hours. |
| Start investigation | `POST /investigations` | Body `{caseId}`. Returns `{id, caseId, userId, displayCode, status, startedAt, progress{stage, hintsUsed}}`. Idempotent: an existing active investigation of that case is returned (one ongoing per user and case). Errors: `404 CASE_NOT_FOUND`, `422 CASE_WITHOUT_STAGES`, `503 DISPLAY_CODE_GENERATION_EXHAUSTED` (retry). |
| Issue invite code | `POST /investigations/{id}/invite-code` | Returns `{code, expiresAt}`. Valid 10 minutes. Each call issues a new code and old ones stay valid until they expire. Not available once the investigation is finished or canceled. |
| List members | `GET /investigations/{id}/members` | Seat cookie, **Display and Lead seats** (Detective gets `403`). `[MemberResponse]`: the lead, the display and the detectives, by `registeredAt`. |
| Remove member | `DELETE /investigations/{id}/members/{memberId}` | `204`. The removed member's open stream is closed by the server within about 5 seconds, and a reconnect is refused. |
| Reveal hint | `POST /investigations/{id}/stages/{stageId}/hints/{hintId}/reveal` | `204`. Idempotent. Hints are revealed in order of their `number`: `409 HINT_OUT_OF_ORDER` when the hint before it is not revealed; `409 STAGE_NOT_CURRENT` for another stage. |
| Reveal solution | `POST /investigations/{id}/stages/{stageId}/reveal` | `204`. A stale `stageId` is a silent no-op that still returns `204`. |
| Unlock next stage | `POST /investigations/{id}/stages/{stageId}/unlock` | `204`. Needs the solution revealed first, otherwise `409 SOLUTION_NOT_REVEALED`. On the last stage: `409 NO_NEXT_STAGE`. |
| Accuse | `POST /investigations/{id}/solve` | Body `{characterId}`. `204` whether right or wrong; the outcome comes only as an event. The Lead has 3 wrong accusations. Errors: `409 STAGE_NOT_FINAL`, `409 INVESTIGATION_ALREADY_FINISHED`, `409 INVESTIGATION_ALREADY_CANCELED`, `404 CHARACTER_NOT_FOUND`. |
| Abandon | `POST /investigations/{id}/abandon` | `204`. Moves an `ONGOING` investigation to `CANCELED`, records `investigation.canceled` and closes every stream. The progress is lost and the case can be started again. Idempotent on a canceled investigation; `409 INVESTIGATION_ALREADY_FINISHED` on a finished one. |
| Take lead seat | `POST /investigations/{id}/members/lead` | `201` plus `Set-Cookie` on the first call, `200` with no cookie on later calls from the same browser. Returns `MemberResponse`. |
| Add board note | `POST /investigations/{id}/board/notes` | Body `{noteId (client UUID), text (1-500), characterId?}`. `204`. Idempotent on `noteId`. Max 50 notes. |
| Edit board note | `PATCH /investigations/{id}/board/notes/{noteId}` | Body `{text}`. `204`. |
| Remove board note | `DELETE /investigations/{id}/board/notes/{noteId}` | `204`. |

Board errors (add, edit and remove): `400 INVALID_INVESTIGATION_ID`, `INVALID_USER_ID`, `INVALID_NOTE_ID`, `INVALID_NOTE_TEXT`; `404 BOARD_NOT_FOUND`, `NOTE_NOT_FOUND`; `409 INVESTIGATION_NOT_ACTIVE`, `BOARD_FULL`.

### 4.2 Public registration (no token, the code is the credential)

| Operation | Method and path | Body | Result |
|---|---|---|---|
| Register display | `POST /investigations/members/display` | `{displayCode}` (8 digits) | `201`, `MemberResponse` role `DISPLAY`, sets the cookie. Registering again replaces the previous display. |
| Register detective | `POST /investigations/members/detective` | `{inviteCode}` | `201`, `MemberResponse` role `DETECTIVE` with a server-assigned random `name`, sets the cookie. `503 DETECTIVE_NAME_GENERATION_EXHAUSTED` (retry). |

The code alone identifies the investigation, so there is no id in the path and the response carries `investigationId`. Both return `404 INVESTIGATION_NOT_JOINABLE` for every failure (wrong, expired or tampered code, finished or canceled investigation). Show one generic "can't join with that code" message. The design caps an investigation at 12 devices (1 Lead, 1 Display, up to 10 detectives); that cap and its `INVESTIGATION_FULL` error are not implemented or in the spec yet.

### 4.3 Seat cookie reads (any role unless noted)

| Operation | Method and path | Notes |
|---|---|---|
| Investigation state | `GET /investigations/{id}` | Status and the current stage with its content, filtered by seat role. See section 4.4. |
| Event stream | `GET /investigations/{id}/events` | SSE. Query `lastEventId` or header `Last-Event-ID` replays missed events. |
| Phone entries | `GET /investigations/{id}/phone?after=<n>&limit=<=100>` | `{entries: [...]}`, oldest first. Calls and voice notes carry a signed `audioUrl` (4 hours, signed on every read). |
| Evidences | `GET /investigations/{id}/evidences` | `[{id, name, stageId, stageNumber, documentUrl}]`, every stage up to the current one. `documentUrl` is signed, expires after 4 hours. |
| Characters | `GET /cases/{caseId}/characters?investigationId={id}` | `[{id, name, imageUrl}]`. `imageUrl` is signed, expires after 4 hours. |
| Culprit | `GET /investigations/{id}/culprit` | **Display seat only.** The character who did it and the walkthrough, readable only after the Lead used the 3 accusation attempts without naming the culprit; otherwise `409 ACCUSATION_ATTEMPTS_NOT_EXHAUSTED`. |
| Board | `GET /investigations/{id}/board` | **Display and Lead seats.** Detective gets `403`. Returns `{generalNotes: [{id, text}], characterNotes: [{characterId, name, notes: [...]}]}`. |

On all of these, `401` means the cookie is missing or invalid, or the investigation is no longer active (abandoned, unknown, or finished more than 15 minutes ago). The UI treats it as a disconnection and shows "this investigation has been abandoned".

### 4.4 Investigation state

`GET /v1/api/investigations/{investigationId}`: seat cookie, any role. One read that gives a freshly loaded or refreshed client its whole state. Only the current stage is returned, not the history.

| Field | Detective | Display and Lead |
|---|---|---|
| `id`, `caseId`, `status` (`ONGOING`, `FINISHED`; a `CANCELED` investigation cannot be read), `startedAt` | yes | yes |
| `currentStage`: `id`, `number`, `title`, `totalStages` | yes | yes |
| Challenge of the current stage | yes | yes |
| `hintsUsed`, `accusationAttemptsLeft` (3 down to 0) | no | yes |
| `hints`: every hint of the current stage with `number`, `id`, `text` and `revealed` | revealed ones only, no `revealed` flag | yes |
| Solution or walkthrough, only once revealed, and `solutionRevealed` (whether it was) | no | yes |

Never returned to any role: `displayCode`, `userId`, the culprit id, unrevealed solutions. Unrevealed hints are returned to the Display and the Lead only.

The role projection is done in the REST layer (the operation's mapper, from the seat's role). The application layer returns the hints of the current stage with their `revealed` flag and the solution only once revealed; the mapper narrows the hints to the revealed ones for a Detective. The UI must not assume the fields above are present for a Detective.

Refetch it on `stage.unlocked`, `stage.hintRevealed`, `stage.solutionRevealed` and `accusation.succeeded`, and on every (re)connect. The end is `FINISHED` however the players got there; a `FINISHED` status means show the end screen without waiting for an event already missed.

### 4.5 Never call from the UI

- `POST /investigations/{id}/events` (development only, will be removed)
- `POST /cases` (development only)
- `POST` and `DELETE /cases/{caseId}/documents` (development only)

## 5. Event stream contract

Each SSE message has `id` = sequence, `event` = type, `data` = `{investigationId, sequence, type, audience, createdAt, payload, replayed}`. A `: heartbeat` comment arrives every 20 seconds.

| Type | Audience | Payload | UI reaction |
|---|---|---|---|
| `stage.unlocked` | everyone | `stage` | Re-read evidences and the investigation state. Animate "new stage". |
| `stage.hintRevealed` | everyone | `stage`, `hint`, `hintNumber` | Re-read the investigation state and show the hint. |
| `stage.solutionRevealed` | display and lead | `stage` | Re-read the investigation state and show the solution. |
| `phone.messageReceived` | everyone | `phoneEventId` | Read `/phone?after=<last number held>`. `phoneEventId` is the case script's id for that message, not a per-delivery id. The server announces each one once, so it repeats only when a reconnect replays the same event (same sequence, `replayed: true`). Dedupe on the sequence, and on the phone entry when animating or playing a sound. |
| `phone.callReceived` | everyone | `phoneEventId` | Same as above. |
| `board.noteAdded` | display only | `noteId` | Animate the note, then re-read the board. The Lead is the only writer and re-reads the board after its own writes, so it gets no board events. |
| `board.noteEdited` | display only | `noteId` | Same. |
| `board.noteRemoved` | display only | `noteId` | Remove the note, then re-read the board. |
| `member.joined` | display and lead | `memberId`, `role` (`lead`, `display`, `detective`), `detectiveName` (detective only) | Re-read the list of members. |
| `member.removed` | display and lead | `memberId` | Re-read the list of members. A removed display or lead seat may still receive its own removal until the server closes its stream (about 5 seconds). |
| `accusation.failed` | everyone | `characterId`, `attemptsLeft` (1 or 2; display and lead only) | "Wrong accusation". The Lead can try again. |
| `accusation.attemptsExhausted` | everyone | `characterId` | The last wrong accusation. Replaces `accusation.failed` for the 3rd failure and is followed by `investigation.ended`; the Display then reads the culprit. |
| `accusation.succeeded` | everyone | `characterId` | "Case solved". Followed by `investigation.ended`. |
| `investigation.ended` | everyone | none | Terminal: the server closes the stream. Close the `EventSource` and do not reconnect (within 15 minutes a reconnect receives the missed events and is closed again, after that it gets `401`). Show the end screen. |
| `investigation.canceled` | everyone | none | The Lead abandoned the investigation. Terminal like `investigation.ended`: close the `EventSource`, do not reconnect, show "this investigation has been abandoned". |

Rules:

- Browsers reconnect `EventSource` automatically and send `Last-Event-ID`. The UI should also keep the last sequence it saw.
- When `replayed` is `true`, update state silently and do not replay animations or sounds.
- With no last event id the stream starts after the latest event and sends no backlog. On first load, fetch the full state from the REST reads, then open the stream.
- A client that falls too far behind is disconnected. Reconnect with the last event id.

## 6. Experiences

This section gives the data and journey of each view. Layout, theme, sound and device behavior are in `docs/ui-views-and-experience.md`.

### 6.1 Display (anonymous, big screen)

**Auth:** cookie only, after registering with the display code.

**Journey**
1. Open the join page, enter the 8-digit display code, call `registerDisplay`. The code alone identifies the investigation.
2. Open the stream, then load evidences, characters, phone and board.
3. Stay live until `investigation.ended`.

**It shows**
- Stage and progress from the investigation state read (section 4.4): current stage title and number, "stage n of total", challenge, revealed hints and solution.
- Evidence gallery: cards with the evidence name and the `documentUrl` image. New stages add cards.
- Characters: portrait wall with names.
- Phone feed: incoming messages and calls, newest highlighted, with the sender (known character name, or unknown label) and content (text, image or voice note). See the media gap in section 9.
- Hints and solution when revealed.
- Detective board: general notes plus notes grouped by character, animated on note events.
- Accusation outcome and the end screen; after the attempts are exhausted, the culprit and the walkthrough from the culprit read.

The Display has no controls. It is read-only. Only the Display and the Lead may read the board.

### 6.2 Lead (signed-in owner, game master)

**Auth:** Bearer for commands, cookie for reads.

**Journey**
1. Sign in, then `registerUser`.
2. `searchCases`, pick a case, `createInvestigation`. Show the `displayCode` big, with a join link for the Display (the code is all it needs).
3. `registerLead` (once per browser), then open the stream.
4. Lobby: `issueInviteCode` (show the code, a QR and an expiry countdown), `searchMembers`, `removeMember`.
5. Stage loop: reveal hints, reveal solution, unlock next stage. On the last stage, accuse.
6. The investigation ends when the Lead solves the case or uses the 3 attempts; `abandon` cancels it at any time.

**It shows and does**
- My cases list (title, purchase date).
- The display code and the invite code with expiry.
- A member list with a remove action.
- Stage controls: every hint of the stage with its `revealed` flag (revealed in order), "Reveal solution" (enabled while `solutionRevealed` is false), "Unlock next stage" (enabled once `solutionRevealed` is true and the stage is not the last).
- Characters picker with portraits for the accusation, enabled only on the final stage.
- Board management: add, edit and delete notes, general or per character.
- Phone feed and evidences, same as the Display.
- Outcome feedback: a wrong accusation shows the attempts left and lets the Lead retry, up to 3.
- An "Abandon investigation" button with confirmation (the progress is lost).

### 6.3 Detective (anonymous, phone)

**Auth:** cookie only, after registering with an invite code.

**Journey**
1. Open the join link, enter the invite code, `registerDetective`. Show the assigned `name`.
2. Open the stream, then load the investigation state, evidences and characters.
3. Stay live until `investigation.ended`.

**It shows**
- The detective's assigned name.
- The current stage title, number and challenge, and the case status (section 4.4).
- Evidences up to the current stage, with image or document viewer.
- Characters with portraits.
- Accusation outcome (a stamp with the accused character, without attempts left) and the end screen, which shows no culprit or walkthrough (the culprit read is Display only).

The Detective has **no in-game phone and no sound**: the phone is a Display feature. It has two sections, Case and Characters.

**It does not show:** unrevealed hints, the solution (audience is display and lead), or the board (`403`). It does show revealed hints, read from the investigation state and announced by `stage.hintRevealed`.

The API gives a Detective no write operations, so the Detective is a read-only observer.

## 7. Cross-cutting requirements

- **Seat persistence.** Store `{investigationId, memberId, role, name}` per investigation. After a page refresh, reopen the stream with the stored last sequence. A refresh must not call `registerDetective` again, because that creates a new detective with a new name. `registerLead` is idempotent and `registerDisplay` replaces the display, so only the Detective needs this care.
- **Signed URL expiry.** Documents and portraits expire after 4 hours. Refetch evidences and characters on a load error from storage, or on a timer.
- **Error handling.** Branch on `code`, never on `error` text.
  - `401` on a seat read: disconnected; show "this investigation has been abandoned" and return to the join screen.
  - `401` on a Bearer call: re-authenticate.
  - `403 FORBIDDEN`: missing scope, or wrong seat role.
  - `409` and `404` codes: map each to a specific message (for example `SOLUTION_NOT_REVEALED`, `STAGE_NOT_FINAL`).
  - `503` on the two generators: retry.
- **Idempotent writes.** Reveal hint, reveal solution, unlock stage and add note are safe to retry.
- **Connection state.** Show an indicator tied to the SSE state.
- **Legibility.** The Display is read from a distance: large type, high contrast.
- **No secrets in client logs.** Codes and tokens stay out of logs, analytics and URLs where possible.

## 8. Suggested screens

| Role | Screens |
|---|---|
| Lead | Sign-in, Case list, Lobby (display code, invite code, members), Stage control, Accusation, Board editor, Ended or abandoned |
| Display | Join (code), Live wall (evidence, characters, phone, board, hint or solution overlays), Accusation outcome, Ended |
| Detective | Join (code), Case (stage, revealed hints, evidences), Characters, Accusation outcome, Ended or abandoned |

## 9. Gaps in the current API

None is blocking for the beta. The full status of every gap, with the evidence and the decisions, is in
`docs/ui-gaps-and-frontend-plan.md`. Summary:

1. **Stage content and investigation state: closed** by `GET /investigations/{id}` (section 4.4), for every role.
2. **Phone media: audio done, images deferred.** Calls and voice notes return a signed `audioUrl` (valid 4 hours, signed again on every read); `recording` and `key` are object keys the UI ignores. Image messages have no URL, so beta cases must not use them (post-beta).
3. **The case cover URL: closed.** `GET /cases` returns a signed `coverUrl` (valid 4 hours). A cover that was never uploaded gives a broken image.
4. **The Lead cannot list board notes: closed.** `GET .../board` is for the Display and the Lead seats.
5. **Finding the investigation from a code: closed.** The Display and Detective register with the code alone and the response carries `investigationId`; put the invite code in a URL fragment so it stays out of server logs.
6. **Cookie `Path`: closed.** The header text says `Path=/v1/api`.
7. **Removing a member or replacing the display closes their stream** within about 5 seconds.
8. **Display-code guessing is not rate limited**, and detective invite codes are reusable until they expire (documented known gaps; throttle in front of the API before exposing it).
9. **No Detective write operations: closed by decision.** Detectives are investigators in real life, not in the app; the Lead is the scribe.
10. **The 12-device cap is not implemented** (section 4.2).
11. **Seat friction.** One cookie per investigation per browser, so the Lead and the Display need separate devices; the UI guides the Lead to open the Display on another device. Same-device is post-beta.
12. **Out of beta:** "continue where you left off" and pausing an investigation.

## 10. Open questions for the product owner

1. ~~Should detectives be able to do anything beyond reading?~~ Answered: no, they are read-only.
2. How do Display and Detective receive the join link: QR on the Lead screen, a typed URL, or both?
3. ~~Should the Lead see the board and the hint and solution text on their own screen?~~ Answered: yes, the Lead reads the board, every hint and the solution.
4. What is the Display target: a TV browser, a Chromecast tab, or a laptop?
5. Is there a language requirement for the UI copy and the case content, or English only?
