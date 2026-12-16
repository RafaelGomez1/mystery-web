# Copy deck: noir voice

Proposal to rewrite `src/i18n/es.ts` in the voice of a Spanish police procedural / hard-boiled novel. Nothing is applied yet. Keys are the `es.ts` paths.

Revision 2: your wording changes are in (Tablero, Inspector, Corcho, the investigation phone, `pistas` only, `patrulla`, `acusación` kept, the strings you asked to keep).

## The problem today

1. **Too explanatory.** Leads repeat what the screen already shows ("Elige un caso para abrir su expediente. Si ya tienes una investigación en marcha, continuarás donde la dejaste.").
2. **Customer-support tone.** "No hemos podido…", "Inténtalo de nuevo", "Algo ha fallado": that's a bank app talking, not a police station.
3. **Theme only on the surface.** Loading lines and stamps are in character ("Colgando el corcho…"); titles, buttons and errors are not.
4. **Mixed terms.** `Evidencias` vs `Pruebas` for the same tab; `mesa` / `sala` / `grupo` for the same people; `Quitar` for both a person and a note.

## Voice rules

- **Short, dry sentences.** Like a station sergeant: one idea, full stop. Cut any sentence that describes what the screen already shows.
- **The world speaks in titles, the UI speaks in buttons.** Titles, stamps, loaders and empty states can be in character. Buttons stay a clear verb plus object; jargon goes on a button only when nobody could misread it.
- **Use the jargon of a Spanish police station.** expediente, diligencias, atestado, ficha, cotejo, coartada, precinto, dar carpetazo, archivar, comisaría, patrulla, de servicio, sin novedad.
- **One word per concept, always** (see the glossary). No synonyms for variety: a hint is always a `pista`, the shared screen is always the `tablero`.
- **Keep money, identity and destructive actions plain.** Purchase, sign-in and "this can't be undone" stay literal. The flavour goes in the title, never in the consequence.
- **Errors: an in-character title, a plain way out.** "Se ha cortado la línea" + "Comprueba tu conexión."
- **Screen-reader strings stay functional** (`zoomIn`, phone controls, `*Label`, `announce*`), but use the glossary terms.
- **tú to the Inspector, vosotros to the room**, as today.

## Glossary (one word per concept)

| Concept | Today | Proposed |
|---|---|---|
| The people playing | mesa, sala, grupo | **la patrulla** |
| The shared TV / laptop (Display) | pantalla de la sala | **el tablero** (`Tablero` in titles). Its first mention in the briefing and the desk hint still says it's a TV or laptop. |
| The note board | Tablero / corcho | **el corcho** (`Corcho` as the tab label too) |
| Lead's role label | Líder / quien dirige el caso | **Inspector** |
| Hints | pista (+ "soplo" in rev. 1) | **pista**, always |
| Evidence | Evidencias / Pruebas | **Pruebas**, everywhere ("evidencias" is an anglicism) |
| The case phone | teléfono del caso | **el teléfono de la investigación** |
| Accusation phase | Acusación | **la acusación** (unchanged) |
| Remove a person | Quitar | **Retirar** |
| Remove a note | Quitar | **Arrancar** (matches the peel-and-crumple animation) |
| Abandon | Abandonar la investigación | **Dar carpetazo** |
| Invite code | código de invitación | **pase** (button "Expedir pase", hint mentions QR) |

---

## Sign-in & identity

| Key | Today | Proposed |
|---|---|---|
| signIn.title | Abre el expediente | **Identifícate** |
| signIn.lead | Inicia sesión para abrir tus casos y dirigir la investigación. | **Solo personal autorizado.** |
| signIn.notConfigured | El acceso no está disponible en este momento. Inténtalo más tarde. | **Comisaría cerrada. Vuelve en un rato.** |
| signIn.failed | No hemos podido iniciar sesión. Inténtalo de nuevo. | **No te tenemos fichado. Prueba otra vez.** |
| signIn.stalled | No hemos podido iniciar sesión: la ventana de Google no se ha abierto. Pulsa el botón otra vez. | **La ventana de Google no se ha abierto. Pulsa otra vez.** |
| routeLoading.display | Preparando la pantalla… | **Montando el tablero…** |
| identity.print.text / callback.text | Estamos comprobando tu identidad. | **Comprobando tus huellas.** |
| identity.match.text | Preparando tu mesa de investigación. | **Buscando tu ficha.** |
| identity.enter.text | Pasa a tu mesa. | **Adelante, inspector.** |
| identity.stalled.title | Esto está tardando demasiado | **El archivo no contesta** |
| identity.stalled.text | No hemos podido confirmar tu sesión. Recarga la página; si sigue igual, empieza de nuevo y vuelve a entrar. | **Recarga. Si sigue igual, empieza de cero.** |
| bootstrap.missingEmailTitle | Tu cuenta de Google no tiene un correo verificado | **Sin correo verificado, no hay ficha** |
| bootstrap.missingEmailText | Necesitamos un correo verificado para identificarte. Verifícalo en tu cuenta de Google o entra con otra cuenta. | **Verifica tu correo en Google o entra con otra cuenta.** |
| bootstrap.failedTitle | No hemos podido preparar tu mesa | **No hay mesa libre** |
| bootstrap.failedText | Algo ha fallado al registrarte. Inténtalo de nuevo. | **Fallo al darte de alta. Prueba otra vez.** |
| header.defaultName | Líder | **Inspector** |

## Mis casos

| Key | Today | Proposed |
|---|---|---|
| cases.lead | Elige un caso para abrir su expediente. Si ya tienes una investigación en marcha, continuarás donde la dejaste. | **Los casos abiertos siguen donde los dejaste.** |
| cases.emptyTitle | Todavía no tienes casos | **Archivo vacío** |
| cases.emptyText | Elige uno en el catálogo. Cuando lo compres aparecerá aquí, listo para abrir. | **Ni un caso que llevarte a la boca. Pásate por el catálogo.** |
| cases.slowText | Está tardando más de lo normal. | **El archivero va lento hoy.** |
| cases.errorTitle | No hemos podido abrir el archivo | **El archivo está precintado** |
| cases.openFailedTitle | No hemos podido abrir ese expediente | **Ese expediente se resiste** |
| cases.purchasedLabel | Comprado | **Adquirido** |

## Catálogo & case page

| Key | Today | Proposed |
|---|---|---|
| catalogue.lead | Casos para tu próxima noche de investigación. Mira cuántos jugadores admite cada uno y cuánto dura antes de elegir. | **Casos sin resolver. Elige el tuyo.** |
| catalogue.emptyTitle | El catálogo está vacío por ahora | **Sin casos nuevos** |
| catalogue.emptyText | Todavía no hay casos a la venta. Vuelve pronto: estamos preparando los próximos expedientes. | **La ciudad está tranquila. Por ahora.** |
| catalogue.errorTitle | No hemos podido abrir el catálogo | **El catálogo no aparece** |
| catalogue.roomLine | Se juega con una pantalla compartida y los móviles de tu grupo. Tú diriges la partida desde el tuyo. | **Un tablero para la sala (tele o portátil) y un móvil por detective. Tú llevas el caso desde el tuyo.** |
| catalogue.confirmText | Lo tendrás en Mis casos y podrás abrirlo cuando quieras, con el grupo que quieras. | **Queda en tu archivo para siempre. Ábrelo cuando quieras.** |
| catalogue.bought | Caso añadido a tu archivo. | **Archivado. Es tuyo.** |
| catalogue.buyFailedTitle | No hemos podido completar la compra | **La compra no se ha hecho** *(plain: money)* |
| catalogue.notFoundTitle / Text | Este caso no está en el catálogo / Puede que ya no esté a la venta. | **Caso retirado** / **Ya no está a la venta.** |

## Inspector's desk

| Key | Today | Proposed |
|---|---|---|
| desk.displayCode | Código de la pantalla | **Código del tablero** |
| desk.displayHelpLabel | Cómo abrir la pantalla | **Cómo abrir el tablero** |
| desk.displayCodeHint | Escríbelo en la pantalla de la sala (un televisor o un portátil) para mostrar el caso. | **Tecléalo en el tablero: la tele o el portátil de la sala.** |
| desk.otherDevice | Ábrela en otro dispositivo o navegador: este ya está en uso como tu mesa de líder. | **En otro aparato: este es tu mesa.** |
| desk.displayCodeHidden | Por seguridad, el código solo se muestra al abrir el caso. | **Clasificado. Solo se ve donde abriste el caso.** |
| desk.displayStub / displayTitle | Pantalla / Pantalla de la sala | **Tablero** |
| desk.reconnecting | Recuperando tu sitio en la mesa… | **Volviendo a tu puesto…** |
| desk.abandoned | No podemos acceder a esta investigación | **Caso fuera de tu jurisdicción** |
| desk.abandonedText | Puede que se haya abandonado o terminado hace tiempo (…), o que este navegador haya perdido tu sesión en la investigación. Vuelve a tus casos para abrir otro expediente. | **Se cerró, se archivó hace más de 15 minutos o este navegador perdió tu sesión. Vuelve a tus casos.** |
| desk.noAccess | *(new: the used ticket's stamp on the Lead)* | **Sin acceso** |
| desk.loadFailed | No hemos podido abrir la mesa de investigación | **Tu mesa no responde** |
| desk.roomCount | {{count}} en la mesa | **{{count}} de servicio** |
| desk.membersTitle | En la sala | **La patrulla** |
| desk.tabs.evidence | Evidencias | **Pruebas** |
| desk.tabs.board | Tablero | **Corcho** |
| desk.tabs.room | Sala | **Patrulla** |

## Briefing ("Cómo se juega")

Today it is a manual. Proposed: an operations briefing, one line per job.

| Key | Today | Proposed |
|---|---|---|
| briefing.name / open | Cómo se juega | **Instrucciones de servicio** |
| briefing.start | Empezar el caso | **Abrir diligencias** |
| briefing.seats.title | Tú diriges el caso | **El caso es tuyo** |
| briefing.seats.lede | Tres pantallas, conectadas en directo. Tú llevas el caso desde este móvil. | **Tres pantallas, una patrulla. Tú mandas desde este móvil.** |
| briefing.seats.leadTag | El líder · tu móvil | **El inspector · tu móvil** |
| briefing.seats.leadJob | Revelas pistas y soluciones, pasas de etapa, escribes en el tablero y acusas. | **Sueltas pistas, destapas soluciones, cuelgas notas en el corcho y señalas al culpable.** |
| briefing.seats.display | La pantalla de la sala | **El tablero** |
| briefing.seats.displayTag | Un televisor o un portátil | *(keep: it's where "tablero" gets its meaning)* |
| briefing.seats.displayJob | Lo que toda la mesa ve a la vez: el caso, lo revelado y el teléfono del caso. | **Lo que ve toda la sala: el caso, lo destapado y el teléfono de la investigación.** |
| briefing.seats.detectivesJob | Siguen el caso, investigan y lo debaten contigo. No cambian nada del juego. | **Investigan y discuten contigo. Miran, no tocan.** |
| briefing.display.title | La pantalla de la sala | **El tablero** |
| briefing.display.lede | La tele o el portátil que ve toda la mesa. Sin cuenta. | **La tele o el portátil de la sala. Sin cuenta.** |
| briefing.display.showEvidence | Las evidencias y el tablero. | **Las pruebas y el corcho.** |
| briefing.display.showPhone | <b>El teléfono del caso</b>, que solo suena ahí. | **<b>El teléfono de la investigación</b>. Solo suena ahí.** |
| briefing.display.hiddenTitle | El código no está en este dispositivo | **El código no está en este aparato** |
| briefing.display.hiddenText | Por seguridad, el código solo se muestra donde abriste el caso. Búscalo en Sala de ese dispositivo. | **Clasificado. Está en Patrulla, en el aparato donde abriste el caso.** |
| briefing.display.waiting | Esperando a la pantalla… | **Esperando señal del tablero…** |
| briefing.display.connected | Pantalla conectada | **Tablero conectado** |
| briefing.detectives.lede | Tus amigos, cada uno con su móvil. Sin cuenta. | **Tus amigos, cada uno con su móvil. Escanean el QR y entran, sin cuenta.** |
| briefing.detectives.issueHint | Vale 10 minutos. Lo escanean con el móvil. | **El pase vale 10 minutos. Puedes expedir otro.** |
| briefing.detectives.seeEvidence | Las evidencias y los personajes. | **Las pruebas y los sospechosos.** |
| briefing.detectives.cannot | No pueden revelar, pasar de etapa ni acusar. | **No revelan, no avanzan, no acusan.** |
| briefing.loop.title | Así avanza una etapa | **El procedimiento** |
| briefing.loop.lede | La mesa debate el reto. Tú sueltas ayuda solo cuando haga falta. | **La patrulla se rompe la cabeza. Tú sueltas pistas solo si hace falta.** |
| briefing.loop.warn | Lo que revelas ya no se puede ocultar. | **Lo destapado no se vuelve a tapar.** |
| briefing.loop.readText | Está en todas las pantallas. | *(keep: here "pantallas" means every device)* |
| briefing.loop.hintTitle | ¿Se atascan? Revela una pista | **¿Atascados? Dales una pista** |
| briefing.loop.solutionTitle | ¿Lo tienen? Revela la solución | **¿Lo tenéis? Destapad la solución** |
| briefing.loop.solutionText | O si se rinden. Sale en la pantalla de la sala. | **O si se rinden. Sale en el tablero.** |
| briefing.loop.unlockText | Llegan evidencias y un reto nuevo. | **Llegan pruebas nuevas. Y otro reto.** |
| briefing.loop.miniNext | ¿Lo tiene la sala? | **¿Lo tiene la patrulla?** |
| briefing.accusation.lede | La última etapa es señalar al culpable. Cuando la mesa esté lista, pulsa <b>Iniciar acusación</b>: la pantalla muestra a los sospechosos y tú señalas a uno desde aquí. | **Al final, se señala al culpable. Pulsa <b>Iniciar acusación</b>: los sospechosos salen en el tablero y tú señalas desde aquí.** |
| briefing.accusation.together | Decididlo juntos. Apuntad las sospechas en el <b>Tablero</b>; la pantalla las muestra. | **Decididlo en patrulla. Lo que colguéis en el <b>Corcho</b> sale en el tablero.** |
| briefing.accusation.miss | Si fallas, pierdes un intento y no puedes volver a señalar a esa persona. | **Si fallas, pierdes un intento y ese sospechoso queda descartado.** |
| briefing.accusation.end | Al acertar, o al tercer fallo, el caso se cierra y todas las pantallas muestran quién fue. | **Al acertar o al tercer fallo, carpetazo: todas las pantallas dicen quién fue.** |

## Stage, hints, solution

| Key | Today | Proposed |
|---|---|---|
| hints.none | Esta etapa no tiene pistas. | **Aquí no hay pistas. Os toca solos.** |
| hints.noneRevealed | Todavía no se ha revelado ninguna pista. | **Ni una pista, de momento.** |
| actions.liveTitle | ¿Lo tiene la sala? | **¿Lo tiene la patrulla?** |
| actions.liveText | Revela las pistas en sus fichas si la mesa se atasca. Para pasar de etapa, antes revela la solución. | **¿Atascados? Suelta una pista. Para avanzar, destapa la solución.** |
| actions.unlockNeedsSolution | Revela antes la solución para desbloquear la siguiente etapa. | **Primero, la solución.** |
| actions.solvedText | La solución ya está en la pantalla. Pasa a la etapa {{n}} cuando la mesa esté lista. | **Solución en el tablero. Etapa {{n}} cuando la patrulla diga.** |
| actions.onScreen | Visible en la pantalla | **Visible en el tablero** |
| actions.nextSolutionText | Cuando el grupo lo haya intentado, revela la solución a la sala. | **Cuando os hayáis quedado sin ideas, destapadla.** |
| actions.revealedNone | Todavía no se ha revelado nada en esta etapa. | **Sin novedad en esta etapa.** |
| actions.noScope / errors.FORBIDDEN | Tu cuenta no tiene permiso para hacer esto. | **No tienes rango para esto.** |
| actions.revealSolution | Revelar la solución | **Destapar la solución** |
| actions.confirmSolutionText | La verá la pantalla de la sala y no se puede volver a ocultar. | **Sale en el tablero. No hay vuelta atrás.** |
| actions.unlock | Desbloquear la siguiente etapa | **Pasar a la siguiente etapa** |
| actions.lastStage | Es la última etapa: aquí se señalará al culpable. | **Última etapa. Aquí se señala al culpable.** |
| actions.failed | No se ha podido completar la acción | **La orden no ha llegado** |

## Pruebas

| Key | Today | Proposed |
|---|---|---|
| evidences.empty | Esta etapa no tiene pruebas nuevas. | **Nada nuevo en el depósito.** |
| evidences.broken | No se puede mostrar | **Prueba dañada** |

## Patrulla (invite + members)

| Key | Today | Proposed |
|---|---|---|
| invite.title | Invitar a los detectives | **Reclutar detectives** |
| invite.hint | Pide a tus amigos que escaneen el código con el móvil. Cada código caduca a los 10 minutos. | **Un QR por pase. Caduca a los 10 minutos.** |
| invite.issue | Generar código de invitación | **Expedir pase** |
| invite.renew | Generar un código nuevo | **Expedir otro pase** |
| invite.issuing | Generando… | **Expidiendo…** |
| invite.active | Invitación activa | **Pase en vigor** |
| invite.dialogTitle | Únete a la mesa | **Únete a la patrulla** |
| invite.valid | Escanéalo con el móvil. Vale durante 10 minutos. | **Válido durante 10 minutos.** |
| invite.expired | El código ha caducado. Genera uno nuevo para seguir invitando. | **Pase caducado. Expide otro.** |
| members.count_* | … detectives en la investigación, contándote a ti | **{{count}} de servicio, tú incluido** |
| members.lead | Líder (tú) | **Inspector (tú)** |
| members.display | Pantalla de la sala | **Tablero** |
| members.since | Desde las {{time}} | **De servicio desde las {{time}}** |
| members.remove / removeConfirm | Quitar | **Retirar** |
| members.removeTitle | ¿Quitar de la investigación? | **¿Retirar del caso?** |
| members.removeText | {{name}} saldrá de la investigación y perderá su sitio en la mesa. Si quiere volver, tendrá que usar un código de invitación nuevo. | **{{name}} sale del caso. Para volver necesitará un pase nuevo.** |
| members.removeDisplayText | La pantalla de la sala dejará de mostrar el caso. Tendrás que abrir otra con el código de la pantalla. | **El tablero se queda a oscuras. Para volver, el código del tablero.** |
| members.removeFailed | No se ha podido quitar a esa persona | **Se resiste a irse. Prueba otra vez.** |

## Corcho (board)

| Key | Today | Proposed |
|---|---|---|
| board.title | Notas del tablero | **El corcho** |
| board.full | El tablero está lleno. Quita una nota para añadir otra. | **Corcho lleno. Arranca una para colgar otra.** |
| board.characterLabel / aboutGroup | Sobre quién va | **Sospechoso** |
| board.add | Archivar en el tablero | **Colgar en el corcho** |
| board.adding | Archivando… | **Colgando…** |
| board.emptyTitle | Aún no hay notas | **Corcho limpio** |
| board.emptyText | Escribe la primera pista que no quieras olvidar. Cada sospechoso tendrá aquí su propia ficha. | **Apunta lo que no cuadre. Cada sospechoso tendrá su ficha.** |
| board.empty | Aún no hay notas. Escribe la primera pista que no quieras olvidar. | **Corcho limpio. Apunta lo que no cuadre.** |
| board.remove / removeConfirm | Quitar / Quitar nota | **Arrancar / Arrancar nota** |
| board.removeTitle | ¿Quitar esta nota? | **¿Arrancar la nota?** |
| board.removeText | Desaparecerá del tablero y de la pantalla de la sala. No se puede deshacer. | **Sale del corcho y del tablero. No se puede deshacer.** |
| board.failed | No se ha podido guardar el tablero | **La nota no se ha quedado pegada** |
| board.noScope | Tu cuenta no puede cambiar el tablero. | **No tienes rango para tocar el corcho.** |

## Accusation

| Key | Today | Proposed |
|---|---|---|
| accuse.intro | Señala al culpable. Tenéis 3 intentos; si los gastáis todos, el caso termina sin resolver. | **Tres intentos. Gastadlos y el caso se archiva sin resolver.** |
| accuse.startText | Cuando el grupo esté listo, abre la acusación: la pantalla de la sala mostrará a los sospechosos y aquí podrás señalar a uno. | **Cuando la patrulla esté lista, inicia la acusación.** |
| accuse.start | Iniciar acusación | *(keep)* |
| accuse.starting | Abriendo la acusación… | **Trayendo a los sospechosos…** |
| accuse.startFailed | No se ha podido iniciar la acusación | **La acusación no ha empezado** |
| accuse.pickHint | Toca un retrato para señalarlo. La pantalla lo mostrará en cuanto acuses. | **Toca un retrato.** |
| accuse.sending | Enviando la acusación… | *(keep)* |
| accuse.confirmText | Si no es el culpable, perderéis un intento. Pensadlo bien con los detectives antes de seguir. | **Si fallas, perdéis un intento.** |
| accuse.confirmButton | Sí, acusar | **Acusar** |
| accuse.notFinal / errors.STAGE_NOT_FINAL | Podrás acusar cuando llegues a la última etapa. | **Aún no hay pruebas para acusar. Llega a la última etapa.** |
| accuse.failed | No se ha podido enviar la acusación | **La acusación no ha llegado** |

## Endings

| Key | Today | Proposed |
|---|---|---|
| finale.exhausted | Se han gastado los 3 intentos | **Tres tiros, tres fallos** |
| finale.loading | Leyendo cómo fue… | **Leyendo la confesión…** |
| finale.failed | No hemos podido leer quién fue. | **La confesión no llega.** |
| abandon.button | Abandonar la investigación | **Dar carpetazo** |
| abandon.title | ¿Abandonar la investigación? | **¿Dar carpetazo al caso?** |
| abandon.text | Se perderá todo el progreso y los detectives y la pantalla se quedarán sin caso. No se puede deshacer, pero podrás abrir el mismo caso desde cero. | **Se pierde todo el progreso y la patrulla se queda sin caso. No se puede deshacer; podrás reabrirlo desde cero.** |
| abandon.confirm / working | Abandonar / Abandonando… | **Dar carpetazo / Archivando…** |
| end.solvedText | Habéis señalado al culpable. | *(keep)* |
| end.exhaustedText | Se han gastado los 3 intentos. | **Cayó, pero no gracias a vosotros.** |
| end.canceledTitle | Investigación abandonada | **Carpetazo** |
| end.canceledText | Has cerrado este expediente. Puedes abrir el caso otra vez desde tus casos. | **Expediente archivado. Puedes reabrirlo desde tus casos.** |
| display.end.solvedText | Habéis resuelto el caso. | *(keep)* |
| display.end.exhaustedText | Se han gastado todos los intentos. | **Cayó, pero no gracias a vosotros.** |

## Detective (phone)

| Key | Today | Proposed |
|---|---|---|
| detective.join.title | Únete a la investigación | **Preséntate en comisaría** |
| detective.join.lead | Abre el enlace que te ha pasado quien dirige el caso, o escribe aquí el código de invitación. | **Escanea el pase o escribe el código.** |
| detective.join.codeLabel | Código de invitación | **Código del pase** |
| detective.join.failed | No se puede entrar con ese código. Pide uno nuevo a quien dirige el caso. | **Pase no válido. Pide otro al inspector.** |
| detective.join.full | La investigación está completa. Pregunta a quien dirige el caso. | **Patrulla completa. Habla con el inspector.** |
| detective.welcome.lead | Tu nombre en este caso es | **Tu nombre en clave:** |
| detective.welcome.text | Es el que verán los demás. Si recargas la página, seguirás siendo tú. | **Así te verá la patrulla. Recargar no te lo quita.** |
| detective.tabs.evidence | Evidencias | **Pruebas** |
| detective.tabs.new | Novedades en las evidencias | **Pruebas nuevas** |
| detective.characters.count_* | … · toca uno para verlo en grande | **{{count}} sospechosos fichados** |
| detective.characters.empty | Este caso aún no tiene personajes. | **Ningún sospechoso. De momento.** |
| detective.announce.solution / strip.lookUp | Solución revelada. Mira la pantalla. / Mira la pantalla | **Solución revelada. Mira el tablero.** / **Mira el tablero** |
| detective.outcome.wrongText | Habéis señalado a {{name}}, pero no es quien buscáis. | **{{name}} tiene coartada.** |
| detective.outcome.wrongTextAnon | Esa no es la persona que buscáis. | **Tiene coartada.** |
| detective.outcome.solvedText | ¡Habéis dado con el culpable! | **Lo tenéis. Caso cerrado.** |
| detective.end.title / text | La investigación ha terminado / El caso está cerrado. | **Fin de las diligencias** / **Caso archivado.** |
| detective.gone.text | Quien dirigía el caso ha cerrado este expediente. | **El inspector ha dado carpetazo al caso.** |
| detective.gone.again | Unirme con otro código | **Usar otro pase** |
| detective.removed.title / text | Has salido de la investigación / Ya no estás en este caso. Pide un código nuevo para volver. | **Te han retirado del caso** / **Pide un pase nuevo para volver.** |

## Display (Tablero)

| Key | Today | Proposed |
|---|---|---|
| display.title | Pantalla de la sala | **Tablero** |
| display.join.title | Abre la pantalla de la sala | **Conectar el tablero** |
| display.join.lead | Escribe el código de 8 cifras que te enseña el líder en su móvil. | **El código de 8 cifras está en el móvil del inspector.** |
| display.join.codeLabel | Código de la pantalla | **Código del tablero** |
| display.join.failed | No se puede entrar con ese código. Comprueba que es el de una investigación en marcha. | **Código sin caso abierto. Compruébalo.** |
| display.sound.gateTitle | ¿Encendemos el sonido? | **¿Con sonido?** |
| display.sound.gateText | El navegador necesita un toque para poder sonar. Pulsa cualquier tecla o el botón OK del mando. | **El teléfono de la investigación suena aquí. Pulsa una tecla u OK en el mando.** |
| display.nav.label | Vistas de la pantalla | **Vistas del tablero** |
| display.nav.board | Tablero | **Corcho** |
| display.band.detectives_* | {{count}} detective(s) dentro | **{{count}} de servicio** |
| display.band.detectivesLabel | Detectives en la investigación, contando al líder | **Detectives de servicio, contando al inspector** |
| display.board.region | Tablero de la investigación | **Corcho de la investigación** |
| display.board.noNotes | Sin notas | **Ni una nota** |
| display.board.noNotesText | (nuevo) | **Lo que el inspector apunte sobre {{name}} se colgará aquí.** |
| display.board.back | Volver al tablero | **Volver al corcho** |
| display.board.emptyText | Los sospechosos aparecerán aquí en cuanto empiece la investigación. | **Aquí se ficharán los sospechosos.** |
| display.board.generalEmpty | Todavía no hay notas generales. | **Sin novedad.** |
| display.phone.region / device | Teléfono del caso | **Teléfono de la investigación** |
| display.phone.noMessages / noCalls | Aún no hay mensajes. / Aún no hay llamadas. | **Línea en silencio.** (both) |
| display.gone.title / text | Esta investigación ya no está activa / El líder la abandonó o ya terminó. Introduce otro código para abrir otra investigación. | **Caso cerrado** / **Archivado o abandonado. Introduce otro código.** |
| display.replaced.title / text | Esta pantalla se ha cerrado / Otra pantalla ha ocupado su sitio o el líder la ha retirado. Vuelve a introducir el código para abrirla de nuevo. | **Tablero relevado del servicio** / **Otro tablero ocupó su sitio o el inspector lo retiró. Vuelve a meter el código.** |
| display.gone.stamp / replaced.stamp | *(new: the used ticket)* | **Archivado** / **Relevado** |

## Errors (`errors.*`)

| Key | Today | Proposed |
|---|---|---|
| NETWORK | No hay conexión con el servidor. Comprueba tu red e inténtalo de nuevo. | **Se ha cortado la línea. Comprueba tu conexión.** |
| UNAUTHORIZED | Tu sesión ha caducado. Vuelve a entrar. | **Tu placa ha caducado. Vuelve a identificarte.** |
| CASE_NOT_FOUND | No encontramos ese caso en tu archivo. | **Ese caso no está en tu archivo.** |
| BOARD_FULL | El tablero está lleno (50 notas). Quita alguna para añadir otra. | **Corcho lleno (50 notas). Arranca alguna.** |
| BOARD_NOT_FOUND | No encontramos el tablero de esta investigación. | **Este caso no tiene corcho.** |
| NOTE_NOT_FOUND | Esa nota ya no existe. Hemos actualizado el tablero. | **Alguien la arrancó antes. Corcho al día.** |
| MEMBER_NOT_FOUND | Esa persona ya no está en la investigación. Hemos actualizado la lista. | **Ya no está de servicio. Lista al día.** |
| HINT_OUT_OF_ORDER | Esa pista no es la siguiente. Revela primero la anterior. | **Por orden: primero la anterior.** |
| STAGE_NOT_CURRENT | La investigación ya ha cambiado de etapa. Hemos actualizado la pantalla. | **El caso ya avanzó. Todo al día.** |
| CHARACTER_ALREADY_ACCUSED | Ese personaje ya está descartado. Elige a otro. | **Ya está descartado. Señala a otro.** |
| INVESTIGATION_ALREADY_FINISHED | Esta investigación ya ha terminado. | **Caso cerrado.** |
| INVESTIGATION_ALREADY_CANCELED | Esta investigación se abandonó. | **Caso archivado.** |
| CASE_WITHOUT_STAGES | Este caso aún no tiene etapas y no se puede abrir. | **Expediente en blanco: no se puede abrir.** |
| DISPLAY_CODE_GENERATION_EXHAUSTED | No hemos podido generar el código de la pantalla. Inténtalo de nuevo. | **No sale el código del tablero. Prueba otra vez.** |
| INVESTIGATION_NOT_JOINABLE | No se puede entrar con ese código. Comprueba que es el de una investigación en marcha. | **Código sin caso abierto. Compruébalo.** |
| generic | Algo ha fallado. Inténtalo de nuevo. | **Algo no cuadra. Prueba otra vez.** |
| notFound.title / text | Aquí no hay nada / Esa página no existe. | **Pista falsa** / **Aquí no hay nada que ver.** |

## Left as is (on purpose)

- `catalogue.buy`, `confirmTitle`, `confirmButton`, `buying`, prices, durations, player counts: money and facts stay literal.
- `signIn.google`: brand pattern.
- `accuse.start`, `accuse.sending`, `end.solvedText`, `display.end.solvedText`, `display.nav.accusation`: kept at your request.
- `common.*`, `evidences.zoom*`, phone controls, `display.notebook.*`: control names stay functional.
- Stamps and tape strings (`Confidencial`, `Escena del crimen · No pasar`, `Archivado`, `Identificado`, `Inocente`, `Culpable`): already in character.

## Cost of applying

- About 600 test assertions match exact Spanish strings (`getByText`, `name: /…/`, across ~59 files in `src/` and `e2e/`); they change in the same commit.
- `docs/noir-theme.md` quotes several strings ("Únete a la mesa", "Generar código de invitación", "Mira la pantalla"…) and names the board "Tablero"; it gets updated so the spec matches.
- Then `npm run lint`, `npm test`, `npm run build`, the e2e pass and fresh screenshots, since several strings change length (most get shorter).
