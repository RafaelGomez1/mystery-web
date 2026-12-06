# UI gaps and frontend plan

Output of `/plan-feature` on `docs/ui-product-definition.md`, checked against `openapi.yaml`, `SeatRoutes.kt`, `ScopeRules.kt`
and the event classes. Revisited on 2026-12-06 against the working tree of branch `hint-numbers-and-stage-hints`: "Solved" means
present there.
Not verified: how members are stored (needed for the member-limit atomicity). The domain-modeler agent was not run.

## 1. Goal and scope

Bring the product definition in line with the code, list the product and technical gaps, and define how to build three views
(Display, Lead, Detective) on a new frontend.

Out of scope for now: same-device Lead and Display (post-beta follow-up), "continue where you left off" and pausing an investigation (post-beta), detective write operations, phone image URLs.

## 2. Decisions taken

1. **Detectives are investigators, not spectators.** Communication and actions happen in real life, off the game. The API stays
   read-only for detectives. The Lead is the group's scribe (board, hints, accusation).
2. **Display and Lead are on different devices for beta.** The one-cookie-per-investigation model stays. Same-device is a
   follow-up after beta and needs a seat model that allows more than one cookie per investigation per browser.
3. **Maximum of 12 devices per investigation, display and Lead included.** No minimum.
4. **The frontend does not exist yet.** Greenfield, separate repository.
5. **Abandoning is its own operation.** `POST .../abandon` (was `finish`); `POST .../solve` is the accusation.

## 3. The product definition is stale in places

| Doc says | Code says |
|---|---|
| Register paths `POST /investigations/{id}/members/display` and `/detective` | `/v1/api/investigations/members/display` and `/members/detective`. No id in the path: the code identifies the investigation and the response carries `investigationId`. |
| Gap 6: the join link must carry the investigation id | Closed. The join link only needs the code. |
| Gap 5 and section 6.1: only Display reads the board | The Lead reads it too (`SeatRoutes.kt`, `x-seat-roles: DISPLAY, LEAD`). Section 4.3 already says so, so the doc contradicts itself. |
| Header: audiences are inferred, not confirmed | Confirmed: `InvestigationEventFeed` filters with `isVisibleTo(role)`. |
| `finish` ends an investigation | Replaced by `abandon` (`CANCELED`, `investigation.canceled`) and `solve` (`FINISHED`, `accusation.*`, `investigation.ended`). |

## 4. Gaps

### Product

| # | Gap | Status | How / evidence |
|---|---|---|---|
| 1 | The Lead cannot reveal a hint it has not seen | **Solved** | `GET /investigations/{id}` returns `currentStage.hints[]` (`id`, `number`, `text`, `revealed`) to Display and Lead; a Detective gets only revealed hints. Hints are revealed in order (`409 HINT_OUT_OF_ORDER`). The investigation snapshots the hints of its current stage. |
| 2 | No signal that a solution exists to reveal | **Solved** | Every stage has a solution (required, non-blank, in both challenge types), so `hasSolution` would always be true and was not added. Instead `currentStage.solutionRevealed` (Display and Lead; absent for a detective) says whether it was revealed; remaining hints are derivable from `hints[]`. Unlocking needs `solutionRevealed` (`409 SOLUTION_NOT_REVEALED` otherwise). |
| 3 | No member events | **Solved** | `member.joined` and `member.removed` (audience Display and Lead), recorded by `LeadRegistrar`, `DetectiveRegistrar`, `DisplayRegistrar` and `MemberRemover`. A display replacement records removed then joined, so no separate "replaced" event. |
| 4 | The Lead gets no board events | **Closed by decision** | The board events stay `Audience.DisplayOnly`. The Lead is the only writer and its UI reads `GET .../board` after every board write, so it needs no events. A second Lead device is not supported in beta (nothing in `registerLead` prevents it) and refreshes to catch up. |
| 5 | Undefined rules | **Solved** | Wrong accusations: 3 attempts (`accusationAttemptsLeft`). The 1st and 2nd wrong ones record `accusation.failed` (`attemptsLeft` 2 then 1); the 3rd records only `accusation.attemptsExhausted` (for everyone, with the accused `characterId`) then `investigation.ended`. There is no scoring, so hints have no effect on it (`hintsUsed` is only shown to the Display and the Lead). The end screen is settled by decision on gap 10. |
| 6 | No "resume" for the Lead | **Closed by decision** | Beta needs no list: the Lead picks the case, and `POST /investigations` returns the ongoing investigation of that case (`200`, same body; one ongoing per user and case), then `registerLead` takes a new seat. A "continue where you left off" home and pausing are post-beta. The UI must keep "start" and "continue" distinct so a resume tap cannot start a new investigation of a case that was just abandoned or solved. |
| 7 | No way to abandon | **Solved** | `POST .../abandon` (scope `investigations:abandon`): `ONGOING` to `CANCELED` plus `investigation.canceled` in one transaction; streams are closed afterwards. |
| 8 | Seat friction | **Open** | Unchanged: one cookie per investigation per browser. Needs a guided "open the Display on another device" step in the UI. |
| 9 | Phone images have no URL | **Closed by decision (post-beta)** | Phone image messages return only an object `key`, so a seat cannot show them (audio, cover, portraits and evidences have signed URLs). Beta cases must not use image messages. Post-beta fix: a document reference for image messages, an `imageUrl` on `ImagePhoneContentPayload` signed on read like `audioUrl`, and the upload path. |

New gaps found on this revisit:

10. ~~The end state is ambiguous.~~ **Closed by decision:** the end state is `FINISHED` however the players got there, and the
    state does not say why. A client that wants to know sees `accusation.succeeded` or `accusation.attemptsExhausted` on the
    stream, or `accusationAttemptsLeft == 0` after a refresh.
11. ~~The Lead and detectives do not receive `accusation.attemptsExhausted`.~~ **Solved:** it is for everyone and carries the
    accused `characterId`; the 3rd wrong accusation no longer records `accusation.failed` with `attemptsLeft` 0.
12. ~~A canceled investigation looks like an unknown one.~~ **Closed by decision:** a seat call that fails with `401` is handled
    by the UI, which shows "this investigation has been abandoned" instead of an error.
13. ~~The 15-minute post-finish seat window.~~ **Closed by decision:** players do not keep the end screen open forever; the window
    only keeps things from being blocked right away.
14. **A replaced display loses its stream** within about 5 seconds; the frontend needs a "this display was replaced" state.

Closed by decision: detectives' write operations (gap 8 of the product definition).

### Technical

| Gap | Status | Note |
|---|---|---|
| Display-code guessing is not rate limited | **Open** | The spec says so; no throttling code exists. Throttle in front of the API before exposing it. |
| Invite codes are reusable until they expire | **Open** | Documented as intended (10 minutes, each call issues a new code). |
| Board edit and remove error codes unconfirmed | **Solved** | `BoardExceptionHandler` maps them and the spec lists `INVALID_*`, `BOARD_NOT_FOUND`, `NOTE_NOT_FOUND`, `INVESTIGATION_NOT_ACTIVE`, `BOARD_FULL`. |

## 5. Backend work

All paths under `src/main/kotlin/mystery/game/backend/investigation/` unless noted. Update `openapi.yaml` first.

### A. Hint listing, numbers and order, solution flag (gaps 1 and 2), done
- Done: hint numbers, hint snapshot on the investigation, ordered reveal, `currentStage.hints[]` per role, `stage.hintRevealed`
  with `hintNumber`.
- Done: `currentStage.solutionRevealed` for Display and Lead (gap 2).
- Never leak the solution before it is revealed, nor an unrevealed hint to a detective.

### B. Member limit of 12 (decision 3), open
- No `InvestigationFull`, `INVESTIGATION_FULL` or cap exists in code or spec.
- Rule: 1 Lead + 1 Display + up to 10 detectives. **Recommended:** limit detectives to 10 and reserve the other two slots, so a
  full lobby never blocks the Lead or the Display. Alternative: first-come cap of 12 on all seats.
- A Display replacement keeps the count. Removing a member frees a slot. A refreshing detective does not register again.
- Domain (`members/domain`): a value object for the limit and an `InvestigationFull` subclass of the sealed members exception.
- Application (`members/application/registerdetective`): count the current detectives through the existing members port and
  reject at 10. A new port method only if no existing one fits.
- Persistence: invite codes are reusable, so two phones can join at once. The check must be atomic (transaction, counter or
  unique-index design). Not yet confirmed how members are stored.
- REST: map `InvestigationFull` to `409` `INVESTIGATION_FULL` in the members exception handler.
- `openapi.yaml`: add the `409` to `registerDetective`, the code to `MemberErrorCode`, and the cap to the description.

### C. Member events (gap 3), done
- `member.joined` and `member.removed` exist with codecs, mapper and recorder. Closed without a "replaced" event.

### D. Lead board events (gap 4), closed by decision
- No change: the board events stay `DisplayOnly`. The Lead UI re-reads the board after each of its own writes.

### E. Documentation, open
- Fix `docs/ui-product-definition.md`: sections 4.2 and 6 (register paths and flows), close gaps 5, 6 and 8, add the cap and
  `INVESTIGATION_FULL`, and replace `finish` with `abandon` and `solve`.

### F. Possible follow-ups from the new gaps
- Gap 10: closed by decision, no change.
- Gap 11: done, see below.

## 6. Tests

- **Application behavior (fakes only):**
  - A Lead state lists every hint of the stage with `revealed`; a detective state lists only the revealed ones (done).
  - The 10th detective joins; the 11th gets `InvestigationFull`.
  - The Lead and Display can still join a full lobby.
  - Replacing a Display does not change the count; removing a detective frees a slot.
- **Controller (WebFlux slice):** strict happy-path payload for any new state field per role; the `409 INVESTIGATION_FULL`
  response; the existing error responses.
- **Adapter (Testcontainers):** concurrent joins at 9 detectives let exactly one through; event codec round trip per new payload.
- **E2E:** one happy-path journey (Lead starts, Detective joins, Lead sees the join event).

## 7. Frontend plan (separate repository)

- One SPA, three lazy-loaded route trees: `/lead/*`, `/display/*`, `/detective/*`. A phone detective never downloads Lead code.
- **Role is a seat, not a login.** A `SeatStore` keyed by `investigationId` holds `{memberId, role, name}` and is the only source
  of "who am I". A role guard per route tree redirects to Join when the seat is missing or a seat call returns `401`.
- **Two API clients:** `bearerClient` (Auth0, Lead only) and `seatClient` (`credentials: 'include'`), both generated from
  `openapi.yaml` so types, error codes and scopes stay in sync. Treat unknown error codes generically.
- **One shared live core:** `useInvestigationStream(seat)` (SSE, last sequence, `replayed` handling). It stops on
  `investigation.ended` **and** `investigation.canceled`. Events only invalidate queries (state, phone, evidences, board,
  members). REST reads stay the source of truth.
- **Capability map:** one `can(action)` from role and token scopes decides what each view renders, including `abandon` and `solve`.
- **Shared components:** evidence gallery, phone feed, character wall, stage header. Display is large type and read-only, Lead is
  controls, Detective is mobile reading.
- **Join links:** `https://app/join#code=...`, code in the fragment so it stays out of server logs.
- **Detective:** reference tool (challenge, revealed hints, evidences, characters). No phone and no sound: the phone is Display only. Optional private notes in `localStorage`, never sent to
  the server; can wait until after beta.
- **End and error states:** the end is `FINISHED` whatever the cause; a seat call that fails with `401` shows "this investigation has been abandoned"; a replaced display needs its own message.
- **Build order:** shared live core, then Detective (smallest), then Display, then Lead. The hint controls of the Lead are
  unblocked (backend item A); the Lead lobby can use member events.

## 8. Risks

- Unrevealed hints must never reach a detective and the solution never before it is revealed (mapper and controller tests assert it).
- A non-atomic count lets a race exceed the cap.
- New event types and error codes are an API change for clients with strict switches.

## 9. Acceptance criteria

- [x] A Lead can reveal a hint using only ids returned by the API.
- [ ] An 11th detective gets `409 INVESTIGATION_FULL`; the Lead and Display never do; the concurrency test passes.
- [x] The Lead lobby updates without polling (member events).
- [x] The Lead board is current after its own writes (it re-reads after each one); no events needed (gap 4).
- [x] No detective response contains unrevealed hints or the solution; the board is Display and Lead only.
- [ ] `docs/ui-product-definition.md` matches the spec.

Proof: `./gradlew test`, `./gradlew integrationTest`, `./gradlew e2eTest`. `OpenApiScopesTest` stays green. Ticks above come
from reading the code and spec, not from a test run.

## 10. Open questions

1. Reserved slots (10 detectives) or first-come 12? Recommended: reserved.
2. ~~Rules for hints and scoring (gap 5).~~ Answered: there is no scoring; wrong accusations are capped at 3.
3. ~~Should abandoning be a separate operation from `finish`?~~ Answered: yes, `abandon`.
4. ~~Should the state expose why an investigation ended (gap 10)?~~ Answered: no, it is always `FINISHED`.
