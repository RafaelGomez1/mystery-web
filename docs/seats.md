# Seats

A **seat** is who this browser is in an investigation: `LEAD`, `DISPLAY` or `DETECTIVE`. One browser can hold
all three seats of the same investigation at once (a laptop that is both the Lead and the room's Display, or
a Lead and a Detective tested side by side).

## How it works

- The API sets one HttpOnly cookie per role: `part-<investigationId>-<role>`. The browser sends all of them
  with every API call.
- Every seat read says which seat it acts as with `?seat=lead|display|detective`. The API reads only that
  role's cookie: a missing parameter or cookie is a 401, a role the route does not allow is a 403.
- `src/seat/seatStore.ts` keeps what the register response said, keyed by investigation **and** role:
  `seatStore.get(investigationId, role)`, `seatStore.remove(investigationId, role)`.

## Writing a screen that reads as a seat

- Call `seatFetch(role, path)` (or an `api.*` method that takes a `role`) and `useInvestigationStream(id, role, ...)`.
  The `role` is a required argument: never build the `seat` parameter by hand, use `withSeat`.
- Lead commands (reveal hint, notes, accusation...) use the Bearer token, not a seat.
- Register calls carry no `seat`: the endpoint says which role's cookie it sets.

## Contract

`api/openapi.yaml` is a copy of the backend's `src/main/resources/static/openapi.yaml` (the master). Update it from
there and run `npm run api:types`; never edit it here.
