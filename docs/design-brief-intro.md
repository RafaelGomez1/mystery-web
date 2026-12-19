# Design brief: the opening scene (intro video)

Every case now opens with a short film that plays on the Tablero when the Inspector starts the investigation. When it
ends, stage 1 arrives by itself. Backend contract: the `mystery` repo, branch `feature/intro-video`
(`startIntro`, `findIntro`, `finishIntro`, `currentStage.kind`). Mockup: `docs/mockups/intro/inicio.html`
(state switcher at the bottom; `?s=lead|display|detective&e=<state>`, `&clean` hides it, `H` toggles it).

Preview mock (`VITE_PREVIEW_MOCK`): the sample game starts on stage 2 as always. Add `?intro=not_started|started|started_no_url`
to any preview page to open on the scene instead (`?intro=off` goes back). The mode is kept in localStorage, so
Lead, Display and Detective tabs share it; `startIntro` / `finishIntro` move it and emit `investigation.introStarted` /
`stage.unlocked` (also across tabs). The film is `public/preview-intro.mp4` (5 s, 320×180, silent, H.264: our own
"Escena inicial · vídeo de prueba" title card, drawn on a canvas and recorded with the browser's MediaRecorder). From the console: `mysteryPreview.game.startIntro()` / `.finishIntro()`.

## Glossary addition

| Concept | Word |
|---|---|
| The intro video | **la escena inicial** (never "intro", "vídeo" or "etapa 0") |
| Starting it | **Empezar la investigación** |
| Skipping it | **Saltar la escena inicial** |

## What each seat shows

Rendered from `currentStage.kind === 'INTRO'` and its `phase`; events only trigger re-reads.

| State | Inspector (Lead) | Tablero (Display) | Detective |
|---|---|---|---|
| `NOT_STARTED` | Masthead (intro title, "caso · Escena inicial", no steps bar) + the yellow next-step card: "¿Todos en sus puestos?" and "Empezar la investigación", nothing else (no readiness line: the Inspector judges when the room is ready; no Skip yet). No hint files, no solution, no unlock. Pruebas, Corcho, Patrulla stay as they are. | Waiting room instead of the wall: case title, "Esperando la señal del inspector.", who is on duty (Inspector + detectives, a newcomer marked "Recién llegado"). Lamp and sound button only. | "Espera la señal", case and intro title, no tabs. |
| `STARTED` | The same view and card style; the card reads "Rodando en el tablero" / "La patrulla está viendo la escena inicial. Al terminar, llega la etapa 1." and its button is "Saltar la escena inicial". No start time. | The film, full screen, nothing over it. Autoplay refused → "Todo listo" + one focused "Reproducir". No `url` or a second error → "La escena no aparece", waiting for the Inspector's skip. After `ended` → dark with "Central abre la etapa 1…" until `stage.unlocked`. | "Mira el tablero", the TV icon in brass. |
| First `CHALLENGE` | The stage, as today. | The usual stage-unlocked tape moment, then the wall. | The usual tape strip, then the stage. |

Skip is offered only once the scene has started (the API would allow it before; the UI does not). It always asks first (confirm dialog: "¿Saltar la escena inicial?" / "La patrulla pasa directa a la etapa 1. La escena
no se puede volver a ver." / Cancelar · Saltar la escena).

## Copy (proposed `es.ts` keys)

| Key | Text |
|---|---|
| intro.dateline | {{case}} · Escena inicial |
| intro.lead.waitText | La patrulla aún no ha visto el caso. Cuando empieces, el tablero pone la escena inicial y la etapa 1 llega sola al terminar. |
| intro.lead.waitTitle | ¿Todos en sus puestos? |
| intro.lead.waitCard | Empieza cuando la patrulla esté lista. Todo arranca en el tablero. |
| intro.lead.start | Empezar la investigación |
| intro.lead.playingTitle / playingText | Rodando en el tablero / La patrulla está viendo la escena inicial. Al terminar, llega la etapa 1. |
| intro.lead.starting | Avisando al tablero… |
| intro.lead.noScope | No tienes rango para empezar la investigación. |
| intro.skip / skipTitle / skipText / skipConfirm | Saltar la escena inicial / ¿Saltar la escena inicial? / La patrulla pasa directa a la etapa 1. La escena no se puede volver a ver. / Saltar la escena |
| intro.failed | La orden no ha llegado. Prueba otra vez. *(as `actions.failed`)* |
| display.intro.label | Central de investigación · Caso abierto |
| display.intro.waiting | Esperando la señal del inspector. |
| display.intro.withSound | La escena inicial empieza aquí, con sonido. |
| display.intro.onDuty_* | {{count}} de servicio |
| display.intro.newcomer | Recién llegado |
| display.intro.empty | Escanead el pase del inspector para entrar |
| display.intro.tapLabel / tapTitle / tapText / play | Escena inicial / Todo listo / La tele necesita un toque para empezar. Pulsa OK en el mando. / Reproducir |
| display.intro.unavailableTitle / Text | La escena no aparece / La grabación no está disponible. El inspector puede saltarla desde su móvil y la investigación sigue. |
| display.intro.after | Central abre la etapa 1… |
| detective.intro.waitTitle / waitText | Espera la señal / El inspector empezará cuando estéis todos. La escena inicial se ve en el tablero. |
| detective.intro.playingTitle / playingText / playingNext | Mira el tablero / Empieza la escena inicial. Que nadie se la pierda. / Cuando termine, la etapa 1 llegará a este móvil. |

## Remote (Display)

Waiting room and "no aparece": focus rests on the sound button (the only control). "Todo listo": focus on
"Reproducir", OK plays. Playing and after: nothing focusable; Back is held by `useBackGuard` and does nothing.

## Open points for approval

1. **"Seguir sin sonido" on the sound gate.** Answering the gate either way counts as the gesture, so the film can start.
   Proposal: the film follows the Tablero's sound setting (muted if the room chose silence) and the waiting room's line
   says so ("…sin sonido: actívalo arriba"), rather than forcing sound on.
2. **The briefing's last button, "Abrir diligencias",** only closes the briefing but now reads like starting the case.
   Proposal: rename it "Ir a mi mesa", so "Empezar la investigación" is the one start.
