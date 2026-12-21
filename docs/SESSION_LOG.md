# Session Log

> Registro cronológico de sesiones de implementación. Cada entrada documenta
> qué se hizo, qué cambió, y qué quedó pendiente.
>
> Lo escribe `protocolo-cierre` (Fase A); lo verifica el humano (Fase B). Sesión
> más reciente arriba. Es cronología: el estado de hoy vive en `docs/HANDOFF.md` y el
> porqué de cada decisión en `docs/ADR.md`. Cuando pase de ~50 entradas, las viejas se
> archivan en `docs/SESSION_LOG_ARCHIVE.md` y acá quedan las últimas 20.

---

## 2026-12-21 (sesión 27) — CHG-029: el flujo de integración continua corre sólo en las puertas

### Resumen
Charlie preguntó si los CI que corren en todas las ramas vienen de AI-first. La
causa principal no está en el paquete: ninguna skill ni template enseña a
diseñar un CI, y el agente usa sus valores por defecto. Lo que sí escribe
el paquete, `ai-first.yml`, corría en todo PR. Se corrigió por
`protocolo-cambios` (CHG-029, ADR-030).

### La revisión
- `plantillas/ai-first.yml` corría con `on: pull_request:` sin filtro: en todo
  PR, también en `qa` → `prod`.
- `grep` en `skills/` y `templates/`: nada sobre diseñar un CI, salvo la fila
  «CI/CD» del template de arquitectura.
- Currulao ya lo había resuelto a mano. Su `ci.yml` corre sólo en las puertas,
  con `concurrency` y filtros de rutas. Su `ai-first.yml` se filtró el
  2026-11-05 (16594a3). Tiene un comentario que dice que `init` lo reescribe:
  es falso (ADR-003).

### Las decisiones de Charlie
- La regla general de diseño de CI va en **una skill nueva**. Es un feature y
  entra aparte, por `protocolo-features`.
- El flujo **no** corre en los PR hacia la rama de integración: el trabajo
  entra ahí con un merge local, y lo cubre el hook.

### Implementación
- `plantillas/ai-first.yml`: `concurrency` por PR y una nota sobre las puertas.
- `src/init.ts`: `puertasCi` y `generarFlujoCi` escriben `branches` y el `if`
  que salta los PR desde ramas de promoción, y con Changesets el PR de
  versiones. Las ramas salen del contrato o de la entrevista, no de lo
  detectado en `origin`. Un flujo existente sin filtro gana un ítem sugerido.
- `src/entrevista.ts`: la ayuda de la pregunta `ci`.
- `test/init-punto-de-control.test.ts`: seis pruebas nuevas.
- Spec del punto de control: criterios 11 y 12 y su nota. ADR-030. CHANGELOG,
  bajo «Sin publicar».

### Validación
- typecheck → PASS (`tsc` dentro de `pnpm test`)
- lint      → no aplica
- tests     → PASS, 184 / 184 por exit code
- `audit:self` → 0 / 100
- Versión: `0.9.1` → `0.9.2` (PATCH): cambia lo que `init` escribe en un
  repo nuevo, sin romper nada ni añadir comando. Charlie pidió publicarla.

### Pendiente para la siguiente sesión
- [ ] La skill de diseño de CI, por `protocolo-features`. Debe llevar el
      criterio de Currulao: comprobaciones sólo en las puertas, nada en cada
      push ni en la rama de integración, despliegue sólo con el push a la rama
      que despliega, `concurrency`, `paths` y `workflow_dispatch`. Pasa de 12
      a 13 skills: requiere ADR, la entrevista y el aviso al sitio.
- [ ] Al publicar la `0.9.2`: avisar al sitio, que documenta `init`, el
      `ai-first.yml` en la referencia de templates y Novedades.
- [x] El tag `v0.9.1` sobre `64b9d27`, puesto por pedido de Charlie.

---

## 2026-12-21 (sesión 26) — La `0.9.0` en npm, el aviso al sitio y el plural de la sincronía

### Resumen
Tras la sesión 25, Charlie pidió el bump y la promoción. Salió la `0.9.0`, y la
sesión del sitio encontró un error de concordancia en el reporte.

### Publicación
- `0.8.2` → `0.9.0` (MINOR). La `0.8.2` nunca se publicó: su entrada del
  CHANGELOG queda «sin publicar» y la `0.9.0` la incluye entera.
- Antes de avanzar `prod`, el aviso a la sesión `ai-first-sitio` con los cuatro
  puntos: `protocolo-cierre`, `protocolo-cambios` (pendiente de la sesión 24), el
  comando y la selección que alterna. Así se cierran los avisos pendientes de
  las sesiones 24 y 25.
- `prod` avanzó a `7783907` con `--ff-only`. El flujo publicó con provenance;
  npm tardó unos dos minutos en servirla. `ai-first ramas` pasó de «dev tiene 2
  commits por promover a prod» a «dev y prod alineadas».

### Lo que devolvió el sitio
- Documentó la `0.9.0` en su `dev` y dejó el commit pendiente de Charlie.
  «Gobierno del contexto» no cambia.
- **Error de plural en `lineaDeSincronia`:** con un commit de desfase decía «le
  faltan 1 commit… tráelos». Corregido, con su prueba. Es de una sola capa, así
  que va sin CHG.
- **La spec contaba tres líneas en el Paso 7** y son dos: la de la integración
  va en la Fase D. Corregida la spec, y esta misma entrada en la sesión 25.
- El tag `v0.9.0` no existe en `origin`. Lo pone Charlie.

### Validación
- typecheck → PASS (`tsc` dentro de `pnpm test`)
- lint      → no aplica
- tests     → PASS, 178 / 178 por exit code
- `audit:self` → 0 / 100
- Versión: `0.9.0` → `0.9.1` (PATCH), por pedido de Charlie

### Pendiente para la siguiente sesión
- [x] Charlie: `git tag v0.9.0 7783907 && git push origin v0.9.0`. Hecho el
      mismo día; su Release existe.
- [ ] Charlie: `git tag v0.9.1 && git push origin v0.9.1` sobre el commit de
      la `0.9.1`, que salió el mismo día con el arreglo del plural (PATCH).

---

## 2026-12-21 (sesión 25) — `ai-first ramas`: limpiar, integrar y vigilar las ramas desde el cierre

### Resumen
Feature nueva por `protocolo-features`, con spec en `docs/specs/ramas.md` y
ADR-029. Charlie pidió que el cierre de sesión borre las ramas de trabajo ya
integradas, como ya lo hacían el sistema de diseño Currulao y el CRM de
Compliance, y que las ramas de promoción queden sincronizadas al publicar.

### La decisión
- Se compararon los cierres de Currulao (barrido más integración con sí
  explícito) y Compliance (sólo barrido). Sus scripts ya diferían: por eso es un
  comando del paquete y no una plantilla que `init` congelaría (ADR-003).
- Charlie decidió: comando, pasos en el **cuerpo** de `protocolo-cierre` y
  sincronía sólo reportada. Validó la spec con las dos recomendaciones
  abiertas: `--integrar` es del comando, y sin banderas sólo se reporta.

### Implementación
- `src/ai-first-md.ts`: la clave `ramas` (`promocion`, `protegidas`), validada.
  `docs/SPEC-PAQUETE.md` §5 la documenta.
- `src/git.ts`: las preguntas y acciones de ramas, en su propia sección.
- `src/glob.ts`: `coincideNombre`, porque `coincide` habría protegido
  `feature/v2` con `v*`.
- `src/ramas.ts`, nuevo: reglas de borrado portadas del script de Currulao,
  `--integrar` y la sincronía. `src/cli.ts`: el comando `ramas`, su ayuda y sus
  códigos de salida.
- `init`: detecta las ramas de `origin` sin `fetch`, pregunta al final de la
  entrevista, escribe `ramas.promocion` o la deja comentada, y la sugiere sobre
  un `AI-FIRST.md` existente.
- `skills/protocolo-cierre/SKILL.md`: Paso 0, Fase D, dos líneas del reporte
  (la de la integración va en la tabla de la Fase D) y tres prohibiciones,
  condicionados a `ramas`.
- Este repo declara `ramas: { promocion: [dev, prod] }`. AGENTS.md y README
  pasan a cuatro comandos; la regla de red de AGENTS.md nombra la excepción.

### Validación
- typecheck → PASS (`tsc` dentro de `pnpm test`)
- lint      → no aplica
- tests     → PASS, 177 / 177 por exit code (20 nuevas; `test-fix` en una ronda)
- `audit:self` → 0 / 100
- `ai-first ramas --limpiar` sobre este repo, en el Paso 0 de este mismo
  cierre: sin ramas para limpiar; «dev tiene 2 commits por promover a prod»,
  que coincide con `git log origin/prod..origin/dev`.

### Pendiente para la siguiente sesión
- [ ] Avisar al sitio, con el publish de la versión que lleve esto: cambió el
      cuerpo de `protocolo-cierre` (capítulo «Gobierno del contexto»: Paso 0 y
      Fase D) y hay un comando nuevo, `ai-first ramas`, que documentar. Se suma
      a los dos avisos pendientes de la sesión 24.
- [ ] Currulao y Compliance pueden pasar de su script a `ai-first ramas`
      declarando `ramas` en su AI-FIRST.md (Compliance necesita
      `protegidas: ["dev-sprint-*"]`). Lo decide cada repo; no es de acá.
- [ ] Fuera de alcance, por si hace falta: la línea «Branch por cambio» de
      `protocolo-cambios` podría decir que la rama sale de la primera de
      `ramas.promocion`. Es otra skill del capítulo del sitio.

---

## 2026-12-18 (sesión 24) — CHG-028: la selección de skills alterna casillas

### Resumen
Implementación de CHG-028, escrito el 2026-10-29 y olvidado sin agregar a git.
Flujo completo de `protocolo-cambios`. Antes, push a `dev` del commit
`407df0d`, que ajustó cuándo `protocolo-cambios` abre un CHG.

### El push de `407df0d`
- El `pre-push` falló porque en `node_modules` faltaba `yaml`. Lo resolvieron
  `pnpm install --frozen-lockfile` y `pnpm run build`.
- El detector cobró P1 por alcance excedido. No era culpa de `407df0d`: el
  CHG-028 suelto en `pending/` fijaba el alcance, y ese commit tocaba otros
  archivos. La lección quedó en el CHANGE_LOG.

### CHG-028
- `src/entrevista.ts`: `interpretarSeleccion` alterna sobre lo marcado.
  `preguntar` repite una selección que recibió texto hasta Enter.
  `preguntaDeSkills` ofrece sólo el versionador del repo. La ayuda se reescribió
  con `ux-writer`, en impersonal.
- Decisión abierta §12: «ninguna» desmarca y vuelve a mostrar la lista, como
  proponía el documento.
- Pruebas: la de selección pasa a alternar, más dos nuevas (la vuelta y el
  versionador). Los lectores de `test/init.test.ts` contestan una vez por clave.
- Prueba manual en una terminal simulada con `script`: «1,4» y Enter dieron lo
  esperado, sin `changeset-review` ofrecido.

### Validación
- typecheck → PASS (`tsc` dentro de `pnpm test`)
- lint      → no aplica
- tests     → PASS, 157 / 157 por exit code
- `audit:self` → 0 / 100
- Versión: `0.8.1` → `0.8.2` (PATCH)

### Pendiente para la siguiente sesión
- [ ] Avisarle al sitio que `protocolo-cambios` cambió (commit `407df0d`).
      Asume el capítulo «Gobierno del contexto», así que el aviso va antes de
      que el commit llegue a `prod`.
- [ ] Con el publish de la versión que lleve CHG-028, avisarle al sitio que la
      pregunta de skills de la entrevista ahora alterna casillas (ADR-025,
      Consecuencias). La documenta el sitio.
- [ ] El hook corrió con Node 24 y el repo fija 22 en `.nvmrc`. Esta vez no
      causó nada, pero conviene `nvm use` antes de empujar.

---

## 2026-10-15 (sesión 23) — CHG-027: `protocolo-cierre` con Changesets sin entrevista, y la `0.8.1`

### Resumen
Corrección del hueco que encontró la sesión del sitio al verificar la 0.8.0.
Flujo corto de `protocolo-cambios`, aprobado por Charlie.

### CHG-027
- `src/adaptacion.ts`: una adaptación puede declarar `sinRespuestas`, que dice
  en qué repos su bloque se escribe sin entrevista. `protocolo-cierre` lo
  declara con Changesets. `seDeduceDelRepo` recibe el escaneo.
- `src/init.ts`: el paso 4b decide en orden. Primero las respuestas de esta
  corrida, después las guardadas, y sin ninguna, sólo lo que sale del repo.
- Una prueba nueva con el caso del sitio, y el contrario: sin Changesets, nada
  cambia.

### Validación
- typecheck → PASS (`tsc` dentro de `pnpm test`)
- lint      → no aplica
- tests     → PASS, 155 / 155 por exit code
- `audit:self` → 0 / 100
- Versión: `0.8.0` → `0.8.1` (PATCH)

### Pendiente para la siguiente sesión
- [ ] Publicar la `0.8.1` y avisar al sitio, que quita su sección de problema
      conocido de la guía de solución de problemas.

---

## 2026-10-15 (sesión 22) — `changeset-review`: la duodécima skill, detectada por Changesets

### Resumen
Feature nuevo por `protocolo-features`. Spec escrita, validada por Charlie e
implementada en la misma sesión que publicó la `0.7.0`.

### Pre-implementación
- Spec en `docs/specs/changeset-review.md`, a partir de la skill local de
  Marimba y del HANDOFF. Charlie la validó con las dos recomendaciones: leer el
  título del PR de versiones del flujo, y escribir ADR-028.
- Reuso: `escanear` se extiende, `git.ts` gana `ultimoTag`, `adaptacion.ts`
  suma una entrada y `yaml` lee el workspace y los flujos. No entra ninguna
  dependencia.

### Implementación
- `skills/changeset-review/SKILL.md`: los seis pasos de Marimba, con señales
  genéricas. Las de un sistema de diseño quedaron como ejemplo en la adaptación.
- `src/init.ts`: `detectarChangesets` deduce los paquetes del workspace sin los
  de `ignore` ni los excluidos con `!`, la rama base, el último tag, si hay
  workspace y el título del PR. Lo que sale entero del repo se adapta aunque no
  haya entrevista.
- `src/entrevista.ts`: `conVersionador` cambia `version-bump` por
  `changeset-review`. Con Changesets no se pregunta `manifiesto`.
- `src/adaptacion.ts`: el bloque de `changeset-review`, la rama Changesets del
  de `protocolo-cierre` y `seDeduceDelRepo`. El encabezado del bloque nombra
  también al repo.
- Conteos de once a doce en README, `skills/README.md`, `AGENTS.md` y HANDOFF.
  Ayuda del CLI al día.
- Aparte, por aviso del sitio: `docs/SPEC-PAQUETE.md` §8 nombra los seis
  comandos, contando `skill`.

### Validación
- typecheck → PASS (`tsc` dentro de `pnpm test`)
- lint      → no aplica
- tests     → PASS, 154 / 154 por exit code (eran 149). Dos rondas:
  - `conVersionador` devolvía la lista original, y `skillsDelPerfil` la mutaba;
  - con `--skills todas` y sin Changesets salía un ítem «la entrevista no
    aporta nada» para `changeset-review`, y ahora no sale.
- `audit:self` → 0 / 100
- Versión: `0.7.0` → `0.8.0` (MINOR: una skill nueva y un `init` que instala
  distinto con Changesets)
- A mano, sobre un monorepo de un paquete: el bloque daba la convención `v<versión>`.
  Changesets usa `<paquete>@<versión>` en todo monorepo; se corrigió y se
  anotó en la spec.

### Pendiente para la siguiente sesión
- [ ] Publicar y avisar al sitio: el paquete pasa de 11 a 12 skills, y `init`
      cambia lo que instala con Changesets.
- [ ] La regla «NO desincronizar versiones» de `version-bump` en monorepos sin
      Changesets. Sigue abierta en el HANDOFF.

---

## 2026-10-15 (sesión 21) — CHG-026: una skill agregada después sale adaptada, y `ai-first skill` instala skills sueltas

### Resumen
Análisis de impacto e implementación completa de CHG-026, en la misma sesión
por pedido de Charlie. A mitad de camino, la bandera `--solo-skills` pasó a ser
el subcomando `ai-first skill` (ADR-027).

### Análisis de impacto
- Sin git, `escanear` se quedaba sin lista y los valores por defecto se
  degradaban sin avisar. Se resolvió pasándole la lista: en una carpeta sin git
  recibe los archivos de la raíz, que es donde están los que deciden esos
  valores.
- Se sumó `src/entrevista.ts` a los archivos afectados, y `src/adaptacion.ts`
  pasó de opcional a obligatorio: trataba igual una clave ausente y una vacía.
- La validación con `i18n` no podía pasar, porque `i18n` no tiene adaptación.
  Se cambió por `test-fix`.
- Charlie decidió que la skill suelta instala y adapta también los protocolos,
  con un aviso de que asumen `docs/`, y que las banderas de `init` que no
  aplican salgan con 2.
- A `--solo-skills` le pesaba el nombre. `--skill`, en singular, quedaba a una
  letra de `--skills`. Se eligió un subcomando. ADR-027 supera el punto 3 de
  ADR-026.

### CHG-026
- `src/ai-first-md.ts` lee el mapa `adaptacion`, que sólo admite cadenas.
- `src/adaptacion.ts`: cada skill declara qué respuestas lee, con
  `clavesQueLeen` y `CLAVES_GUARDADAS`. Una clave ausente ya no se escribe como
  «no hay», y sin `producto` no se adapta lo que depende del perfil.
- `src/entrevista.ts` gana `entrevistarPara` y `cuantasPreguntasPara`, que
  preguntan sólo esas claves. La interpretación de cada respuesta es una sola
  función, compartida con la entrevista completa.
- En `src/init.ts`:
  - `generarAiFirst` escribe `adaptacion`.
  - Sin entrevista y con un `AI-FIRST.md` previo, `iniciar` adapta sólo lo que
    escribe, con `respuestasGuardadas`. Sin perfil, lo dice en un solo
    sugerido.
  - Con entrevista sobre un `AI-FIRST.md` previo, sugiere el YAML para pegar.
  - `instalarSkills` y `enlazarParaClaude` salieron de `iniciar` para servir
    también a `instalarSkillsSueltas`.
- `src/cli.ts`: el comando `skill`, su entrevista en terminal y la ayuda. La
  lectura de la terminal ahora es una sola, compartida por los dos comandos.
- Documentación: `docs/SPEC-PAQUETE.md` §5, que ahora documenta también
  `perfil`, `docs/specs/init-completo.md`, `skills/README.md`, `README.md` y el
  `AI-FIRST.md` de este repo, que declara `perfil` y `adaptacion`.

### Validación
- typecheck → PASS (`tsc` dentro de `pnpm test`)
- lint      → no aplica
- tests     → PASS, 149 / 149 por exit code (eran 135). Una ronda de
  arreglos: el sugerido de «sin perfil» pasó de uno por skill a uno solo, y
  una aserción buscaba «no versiona» dentro de «Si no versionas»
- `audit:self` → 0 / 100
- Versión: `0.6.2` → `0.7.0` (MINOR, por el comando nuevo). La `0.6.2` nunca
  salió ni tuvo tag, así que su entrada del CHANGELOG pasó a la `0.7.0`
- A mano, con el binario sobre una carpeta sin git: `skill
  test-fix,protocolo-cierre` deja sólo `.agents/` y `.claude/`, con los tres
  sugeridos. `--hook-local` sale con 2

### Pendiente para la siguiente sesión
- [ ] Avisar al sitio con el publish de esta versión: cambia el formato de
      `AI-FIRST.md` (las claves `perfil` y `adaptacion`) y la CLI gana
      `ai-first skill`.
- [ ] `changeset-review`, con `protocolo-features`. El detalle está en
      `docs/HANDOFF.md`.

---

## 2026-10-15 (sesión 20) — CHG-025: `init` avisa cuando falta `protocolo-arranque`, y la `0.6.2` en `dev`

### Resumen
Se implementó CHG-025, delegado por la sesión que lo abrió. Un proyecto sin
documentación que termina `init` sin `protocolo-arranque` lo oye en dos
sitios del reporte. El bump a `0.6.2` queda en `dev`, sin publicar.

### CHG-025
- `iniciar` mide `proyectoDocumentado` una sola vez, antes de escribir nada, y
  le pasa ese resultado al entrevistador.
- Después de instalar las skills, si no hay señales de documentación, el
  paquete trae la skill y no hay nada en `.agents/skills/protocolo-arranque`,
  agrega un ítem `sugerido` con la causa y el comando
  `npx @falcux/ai-first@latest init --skills protocolo-arranque`.
- El CLI agrega una línea de cierre después de «Sin entrevista» cuando
  `sugeridos` trae esa ruta. No calcula nada por su cuenta.
- `docs/specs/arranque-de-proyecto.md` lo anota en la pregunta 1 resuelta.
- Siete pruebas nuevas, cinco de `iniciar` y dos del binario. Cubren los diez
  casos de §10 del CHG. Dos pruebas existentes se ajustaron, sin relajarse:
  la del repo vacío ahora espera el ítem en `sugeridos`, y la de `--skills`
  filtra por `escrito`, porque mira qué se instaló.
- No se cargó `ux-writer` para el texto del aviso: este repo no la tiene
  instalada (es un CLI). El texto sigue el del CHG.

### Validación
- typecheck → PASS (`tsc` dentro de `pnpm test`)
- lint      → no aplica
- tests     → PASS, 135 / 135 por exit code; una ronda de `test-fix`
- `audit:self` → P1 por `src/cli.ts`, superficie de decisión. El CHG decide en
  §6 que no es decisión: el commit lleva `<!-- ai-first: sin-decision -->`
- A mano: `init` sobre una carpeta vacía y sin terminal imprime el ítem y la
  línea de cierre, y sale con 0
- Con `--base HEAD~1` después del commit, el check 3 da P1 por `CHANGELOG.md`,
  `package.json` y la spec de arranque. Lee las specs que hay **hoy** en
  `pending/`, y al borrar CHG-025 sólo queda CHG-026, que no las lista. Es un
  falso positivo de cerrar un CHG con otro abierto. El `pre-push` sólo frena
  con P0, así que no bloquea

### Pendiente para la siguiente sesión
- [ ] CHG-026, en sesión limpia, empezando por el análisis de impacto de §7.
      Después, `changeset-review` con `protocolo-features`. El detalle de los
      dos está en `docs/HANDOFF.md`.
- [ ] Publicar la `0.6.2` cuando Charlie avance `prod` y ponga el tag. Hay que
      avisar al sitio con ese publish.

---

## 2026-10-15 (sesión 19) — CHG-026 abierto: agregar una skill después de `init`, y skills sueltas

### Resumen
Charlie preguntó cómo se instala una sola skill y cómo se agrega una olvidada.
Se abrió CHG-026 con las decisiones tomadas y ADR-026. Sin código: el CHG queda
en `docs/changes/pending/` para una sesión limpia.

### Lo que se encontró
- `init --skills X` en un repo ya iniciado instala X, pero sin adaptar: la
  adaptación sólo corre con entrevista en la misma corrida
  (`src/init.ts:742`), y en un repo documentado se salta por defecto.
- De la entrevista sobreviven en `AI-FIRST.md` sólo `fase`, `perfil` y
  `verificacion`; se pierden `secuencia`, `agentes`, `typecheck`, `lint` y
  `manifiesto`.
- El lector del frontmatter ignora claves desconocidas: una clave nueva no
  rompe a un detector viejo ni obliga a cambiar `formato: 1`.
- No había forma de instalar una skill sin la metodología entera.

### CHG-026 y ADR-026
- Se agrega con `init --skills X`, sin comando nuevo.
- Las respuestas que faltan se guardan en un mapa `adaptacion` del frontmatter.
- Sin entrevista, se adapta sólo lo que la corrida escribió.
- `--solo-skills`: sólo skills y enlace, sin git, sin `AGENTS.md`; con
  terminal, una entrevista filtrada por lo que leen las skills elegidas, sin
  persistir.
- Criterio de Charlie para las decisiones: la solución más limpia, no la más
  rápida.

### Lo que se dejó para después
- Una propuesta para monorepos con Changesets. Se decidió una skill aparte,
  `changeset-review`, y no un modo de `version-bump`. Va por
  `protocolo-features`, después de CHG-026.

### Validación
- typecheck → no ejecutado (no hubo cambios de código)
- lint      → no aplica
- tests     → no ejecutado (no hubo cambios de código)
- audit:self → 0 / 100 con CHG-026 en `pending/` y ADR-026 escrita

### Pendiente para la siguiente sesión
- [ ] Implementar CHG-025 y CHG-026 en sesiones limpias. CHG-026 empieza por
      el análisis de impacto (§7), que tiene que resolver de dónde salen los
      valores por defecto de la entrevista reducida sin git.
- [ ] Abrir `changeset-review` con `protocolo-features`, partiendo de la skill
      local que Charlie tiene funcionando en un monorepo con Changesets.

---

## 2026-10-15 (sesión 18) — CHG-025 abierto: avisar cuando falta `protocolo-arranque`

### Resumen
Se revisó cuándo `init` instala `protocolo-arranque` y se abrió CHG-025, que
pide avisarlo cuando un proyecto sin documentación termina sin esa skill. Sin
código: el CHG queda en `docs/changes/pending/` para una sesión limpia.

### Lo que se encontró
- `init` sólo instala la skill cuando entrevista (`src/init.ts:663`). Sin
  terminal, con `--sin-entrevista`, con `--skills` sin ella o desmarcada en la
  entrevista, un proyecto vacío queda sin ella y la salida no lo dice.
- El caso más probable es que lo corra un agente: no tiene terminal
  interactiva, así que no hay entrevista.
- «Documentado» se decide con `AI-FIRST.md`, `AGENTS.md` o un `.md` bajo
  `docs/`, no con PRD ni arquitectura.

### CHG-025
- Charlie eligió avisar, no instalarla por defecto.
- El aviso sale por los cuatro caminos, y en dos lugares: un ítem `sugerido`
  con la causa y el comando, y una línea de cierre en el bloque de avisos.
- Sale una sola vez: la primera corrida escribe `AGENTS.md`, y desde ahí el
  proyecto cuenta como documentado.
- Sin fila de ADR: se revierte con un `git revert`.

### Validación
- typecheck → no ejecutado (no hubo cambios de código)
- lint      → no aplica
- tests     → no ejecutado (no hubo cambios de código)
- `audit:self` → 0 / 100

### Versión
Sin bump. Desde `v0.6.1` sólo cambiaron el flujo de Release (CHG-024) y
documentos; nada de eso viaja en el tarball. CHG-024 ya está en `prod` desde
`0b994ca`, aunque la sesión 17 lo dejó como «viaja con el próximo `prod`».

### Pendiente para la siguiente sesión
- [ ] **Implementar CHG-025** en una sesión limpia, desde
      `docs/changes/pending/CHG-025_aviso-sin-arranque.md`. No tiene decisiones
      abiertas. Hay que calcular `proyectoDocumentado` antes de escribir nada,
      o el `AGENTS.md` de la misma corrida apaga el aviso. Va en un PATCH, porque
      cambia la salida de `init`.

---

## 2026-10-07 (sesión 17) — Los flujos dejan `ubuntu-latest` antes de Ubuntu 26

### Resumen
Los tres flujos y la plantilla de CI que reparte `init` piden `ubuntu-24.04`
(CHG-023, `ad56487`). Sale en un PATCH porque la plantilla viaja en el tarball.

### CHG-023
- GitHub avisó en las corridas de la `0.6.0` que `ubuntu-latest` pasa a
  Ubuntu 26 desde el 2026-10-19. El pendiente decía mirar la primera corrida
  después de esa fecha. Se descartó esperar, porque esa corrida podía ser un
  publish.
- Charlie eligió fijar los cuatro archivos, la plantilla incluida, y sacarlo
  en un PATCH. Quien ya tiene la plantilla escrita conserva la suya: `init`
  nunca sobreescribe.
- Una prueba nueva en `test/publicacion.test.ts` lee los cuatro archivos.
  Se comprobó que falla al restaurar `ubuntu-latest` en la plantilla.
- Sin fila de ADR: se revierte con un `git revert`.

### Validación
- typecheck → PASS (lo corre `pnpm test` al compilar)
- lint      → no aplica
- tests     → PASS, 128 pruebas, por exit code
- `audit:self` → 0 / 100
- GitHub Actions en `ubuntu-24.04` → no ejecutado: corre con el próximo push a `dev`

### La `0.6.1` sale
- Charlie avanzó `prod` a `d9f16b1` y empujó `v0.6.1`. Antes había empujado
  `v.0.6.1`, con un punto de más. Su Release falló como debía: el tag no era
  la versión del manifiesto. Ese tag ya no está en el remoto.
- Las tres corridas usaron `ubuntu-24.04`: `ai-first` en `dev`, publish y
  Release.
- El publish empaquetó a las 16:04:38 UTC, pero npm fecha la versión a las
  16:11:53. `latest` está en `0.6.1`, con provenance SLSA v1.
- **El Release salió en el intento 20 de 20**, a las 16:12:33. El tag llegó
  antes que `prod`, y npm tardó unos 8 minutos en servir la versión. La espera
  de CHG-021 funcionó, pero sin margen.
- El cuerpo del Release no lleva ningún `<br>` en el HTML de la API: CHG-022
  probado en GitHub. Está marcado como «Latest».

### Pendiente para la siguiente sesión
- [x] **El aviso al sitio de la `0.6.1`**: enviado a la sesión `package-sync`.
      Respondió el mismo día: aplicó la `0.6.1` en su `dev`, sin commit hasta
      que Charlie lo apruebe. La plantilla con `runs-on` aparece en una sola
      página, la guía de auditar en local y en CI. Ahí ya dice `ubuntu-24.04`,
      con una nota para cambiar la línea a mano. El número de versión está al
      día, y las salidas de la portada, corridas con la `0.6.1`, no cambian.
- [x] **Ampliar la espera del Release**, de 10 a 30 minutos: CHG-024, en
      `dev` y sin publicar. Viaja con el próximo `prod`, sin versión propia.
      Con 10 minutos, la `0.6.1` alcanzó justo, y relanzar un Release fallido
      pide permisos de admin.
- [x] La respuesta del sitio al aviso de la `0.6.0`: la mandó el 2026-10-05 a
      la sesión `package-update`, que no pidió nada más. Faltaba anotarla acá.

---

## 2026-10-05 (sesión 16) — La 0.6.0 sale a npm, y el Release aprende a esperar

### Resumen
Charlie avanzó `prod` y empujó `v0.6.0`. El flujo publicó la `0.6.0`. Su
Release falló por una carrera con npm, y CHG-021 la corrige para los tags que
vengan.

### La `0.6.0`
- Antes de empujar, la fecha del CHANGELOG se corrigió a 2026-10-01
  (`e7e6724`). La publicación se hizo el 2026-10-05, así que el tarball lleva
  una fecha cuatro días anterior. El CHANGELOG del repo se corrigió a
  2026-10-05 después de que el sitio lo señalara.
- Al primer intento, el modo automático bloqueó avanzar `prod`. Lo hizo
  Charlie, junto con el tag.
- Publicado a las 17:30:16 UTC (corrida 37348849723) y servido a las 17:32:43.
  `latest` en `0.6.0`, el shasum `fb1db1c9…` coincide con el del log, y lleva
  provenance SLSA v1.
- Aviso al sitio enviado a la sesión `package-sync`.

### CHG-021
- La corrida del Release (37348869239) falló con E404: el tag llegó 9 s
  después de `prod`. Relanzarla pide permisos de admin, y la cuenta activa de
  `gh` es `CharlieDesigner`.
- `release.yml` espera hasta 10 minutos, consultando cada 30 segundos. Una
  invariante nueva en la prueba.

### El Release de `v0.6.0`, y CHG-022
- Charlie relanzó la corrida y el Release se creó a las 19:20:10 UTC, como
  «Latest». Pero el HTML que da la API muestra un `<br>` en cada línea: el
  cuerpo sale cortado a 80 columnas, como el CHANGELOG.
- CHG-022: el `awk` une cada párrafo y cada viñeta en una línea, y deja
  intactos los títulos y el código. La prueba ejecuta el programa extraído del
  flujo.

### Validación
- typecheck → PASS (lo corre `pnpm test` al compilar)
- lint      → no aplica
- tests     → PASS, 127 pruebas, por exit code
- `audit:self` → 0 / 100
- Bucle de espera ensayado en local: PASS
- GitHub Actions con el flujo nuevo → no ejecutado: sale con el próximo tag

### Pendiente para la siguiente sesión
- [x] **El Release de `v0.6.0`**: creado tras el re-run, como «Latest».
- [x] Su cuerpo tenía los cortes de línea de antes de CHG-022. Charlie lo
      corrigió con `gh release edit`, usando el texto del `awk` del flujo, y el
      HTML ya no lleva ningún `<br>`.
- [x] **`ubuntu-latest` pasa a Ubuntu 26 a partir del 2026-10-19**: fijado en `ubuntu-24.04`, CHG-023 en la sesión 17., según un
      aviso de GitHub en las corridas. La usan `publish.yml`, `release.yml`,
      `ai-first.yml` y la plantilla de CI que escribe `init`. Mirar la primera
      corrida después de esa fecha.
- [x] La respuesta del sitio al aviso de la `0.6.0`: ver sesión 17.

---

## 2026-09-30 (sesión 15) — El tag crea su Release, y la entrevista deja elegir qué se instala

### Resumen
Dos cambios. El push del tag `vX.Y.Z` crea el Release de GitHub (CHG-019,
`b0a071e`, ya en `prod`). Y la entrevista de `init` deja elegir las skills, el
hook y el CI (CHG-020, `abf1ce2`, en `dev` y sin publicar).

### CHG-019
- El handoff proponía crear el Release desde el flujo de publish. Se descartó:
  a esa hora todavía no hay tag y `gh release create` lo pondría, contra la
  regla de que el tag lo pone Charlie. Charlie pidió la opción más limpia en la
  práctica, y fue el flujo aparte disparado por el tag.
- `.github/workflows/release.yml`: exige que el manifiesto diga la versión del
  tag y que npm la tenga, toma la entrada del CHANGELOG como cuerpo, no toca un
  Release que ya existe y crea con `--verify-tag`. Usa `contents: write` y el
  token del flujo, sin secretos.
- Cuatro invariantes en `test/publicacion.test.ts`. Spec, handoff y AGENTS.md
  al día.
- **Decisión de Charlie:** las versiones hasta la `0.5.4` se quedan sin Release.

### Validación
- typecheck → PASS (lo corre `pnpm test` al compilar)
- lint      → no aplica: el repo no tiene linter
- tests     → PASS, 118 pruebas, por exit code
- `audit:self` → 0 / 100
- Ensayo local de la extracción del CHANGELOG y de la consulta a npm: PASS
- `actionlint` → no ejecutado, no está instalado
- GitHub Actions → no ejecutado: sale con el próximo tag

### CHG-020 — La entrevista deja elegir qué se instala
- Charlie preguntó por qué hacía falta `init` y por qué la instalación no
  mostraba opciones. Con `criterio`, la respuesta fue que `init` es la
  instalación, porque el agente lee el repo y no `node_modules`, y un
  `postinstall` sería la mala práctica. Lo que faltaba eran opciones en la
  entrevista.
- Tipo de pregunta nuevo, `seleccion`. La entrevista ofrece las skills
  opcionales con las del perfil marcadas, y los tres protocolos van siempre.
  Después pregunta por el hook y el CI. Una bandera gana y no se pregunta.
  Con Enter en todo se instala lo mismo que antes.
- ADR-025 supera la parte de ADR-019 donde el perfil decidía. CHANGELOG en
  «Sin publicar», README y `skills/README.md` al día.
- Validación: `pnpm test` en verde por su exit code, con 125 pruebas (7 nuevas).
  Dos de ellas fallan si se quitan los protocolos fijos, y se comprobó.
  `audit:self` da 0 / 100. Corrida real en una pseudo-terminal sobre una
  carpeta vacía: instaló lo elegido y respetó el «no» al hook.

### Pendiente para la siguiente sesión
- [x] **Publicar CHG-020**: salió como `0.6.0` el 2026-10-05, ver sesión 16. Toca
      `version-bump`, avanzar `prod` (lo decide Charlie) y avisar al sitio,
      que documenta la entrevista y ahora tiene tres preguntas más.
- [ ] Un repo ya documentado se sigue saltando la entrevista por defecto, y
      ahí las opciones solo aparecen con `--entrevista`. Si molesta en la
      práctica, es otro cambio.
- [ ] Con el próximo tag, comprobar en GitHub que se creó el Release, con su
      cuerpo tomado del CHANGELOG y marcado como «Latest». Si falla porque npm
      todavía no tenía la versión, es el caso previsto: se relanza la corrida
      desde la pestaña Actions.

---

## 2026-09-29 (sesión 14) — El paquete ante un workspace de polirepos, y la 0.5.4

### Resumen
Charlie quiere que el paquete sirva a un workspace que agrupa varios repos. Se
armó la plantilla en otro repo, se probó el paquete adentro, y lo que falló se
corrigió en los dos lados. La corrección del paquete salió en la `0.5.4`,
publicada por el flujo.

### La plantilla de workspace (otro repo)
- Vive en Autentic-Latam-SAS/atc-develop-workspace, marcada como plantilla, con
  ramas `main` y `dev` y la identidad de AutenTIC. Generaliza el
  atc-comercial-portal-workspace: un manifiesto por repo hijo, un script que
  clona y los agrega al `.gitignore`, y otro que reparte documentos y skills y
  verifica con `--check`.
- Le suma dos protecciones: nunca pisa un archivo que el repo creó por su cuenta,
  y el `AGENTS.md` de cada hijo es del hijo.
- Se probó en copias desechables, con espacios en la ruta: 19 casos, más 6 de la
  adopción de archivos idénticos.
- **Decisión de Charlie:** versionar y subir cada repo no se programa. Lo hace
  el agente siguiendo reglas escritas en el `AGENTS.md` del workspace, con
  confirmación repo por repo.

### El laboratorio: el paquete dentro del workspace
- `audit` da 0 / 100 en los hijos y en el workspace, e `init` en la raíz no
  entra en los repos hijos.
- **Choque 1:** `init` y el sync escriben en la misma carpeta de skills. Con
  `init` primero, el sync tomaba como propias unas skills idénticas a las del
  catálogo, y `--check` quedaba en rojo sin salida. Se corrigió en la plantilla:
  un archivo idéntico se adopta como copia.
- **Choque 2 (CHG-018):** la entrevista adaptaba una skill que era copia del
  workspace, y el siguiente sync borraba la adaptación. Se corrigió en el
  paquete: se reporta como sugerida, igual que una skill enlazada. No se pudo
  correr con entrevista en el laboratorio porque exige una terminal; lo cubre
  una prueba que falla si se quita la protección.

### La `0.5.4`
- PATCH, por CHG-018. Commit `bef679b`, publicado por el flujo en la corrida
  36639996133, a las 22:32:25 UTC, sin pasos manuales.
- Verificado contra el registro: `latest` en `0.5.4`, el shasum `6be5296f…`
  coincide con el del log, y trae provenance SLSA v1.
- Aviso al sitio enviado a `site-update`.

### Lo que esto enseña
- **Usar el paquete dentro de un caso nuevo encuentra lo que las pruebas no
  buscan.** Los dos choques salieron en la primera corrida del laboratorio.
- **Una protección que mira la forma y no la causa se repite.** ADR-020 miraba
  «es un enlace»; lo que importaba era «acá no está la fuente».

### Validación
- typecheck → PASS (dentro de `pnpm test`)
- lint      → no ejecutado (el repo no tiene lint configurado)
- tests     → PASS, 114 / 114 por código de salida
- `audit:self` → 0 / 100
- Revisión de CI en `dev` y flujo de publish, en verde.

### Pendiente para la siguiente sesión
- [x] ~~**Tag `v0.5.4` sobre `bef679b`**~~: Charlie lo puso el mismo día.
- [x] ~~**Respuesta del sitio al aviso de la `0.5.4`**~~: llegó el mismo día.
      La documentan en su `dev` (`fee3732`); pasarla a su `prod` lo decide
      Charlie. Verificaron `latest`, el shasum y la provenance, y leyeron CHG-018
      en el código, sin probarlo con entrevista. Sumaron el segundo caso en las
      dos páginas donde ya explicaban el de la skill enlazada, sin documentar el
      workspace. Su `prod` ya sirve la `0.5.3`.
- [ ] **Usar el workspace con repos reales.** Lo que falle ahí es lo próximo a
      construir. Candidatos que hoy no hacen falta: que `AI-FIRST.md` pueda decir
      «soy workspace» o «soy miembro» (pide ADR), y que el detector absorba el
      `--check` de copias editadas.
- [ ] **El paquete reconoce un texto de otro repo**: la cabecera
      «COPIA DE SOLO LECTURA» de la plantilla. Si la plantilla la cambia, CHG-018
      deja de funcionar sin error.

---

## 2026-09-29 (sesión 13) — El flujo de publish: `prod` con versión nueva publica sola

### Resumen
Se cerró el pendiente 4 del handoff, abierto desde ADR-007. Se hizo por
`protocolo-features`, con la spec `docs/specs/publicacion.md` escrita en la
misma sesión y dos decisiones que tomó Charlie. Queda escrito y probado en
local. Falta que Charlie configure el trusted publisher en npmjs.com.

### El flujo (ADR-024)
- `.github/workflows/publish.yml` corre en cada push a `prod`: la suite, el
  detector con `--estricto` sobre `before...HEAD`, la versión contra la lista
  entera del registro, la entrada fechada del CHANGELOG y un aviso si el tag no
  apunta al commit. Después, `npm publish` por OIDC.
- **Charlie decidió dos cosas.** El detector corre con `--estricto`: un P1 frena
  la publicación, porque publicar no se deshace. Y publica npm 11 en vez de
  migrar a pnpm 11.
- **pnpm 10 no publica con OIDC**; llegó con pnpm 11. Se comprobó antes de
  diseñar, no se supuso, como pedía la lección de CHG-010.
- **Una base que no existe se detecta a propósito.** `gitOpcional` devuelve
  vacío ante una referencia inválida, así que después de un push forzado el
  detector auditaría un rango vacío y pasaría. El flujo comprueba la base con
  `git cat-file` y falla si no está.
- `test/publicacion.test.ts` fija los invariantes del flujo. Se probó mutándolo:
  abrirlo a `dev` y pasar a `pnpm publish` hacen fallar cuatro de las seis
  pruebas.

### Después del feature: CHG-016 y CHG-017
- **CHG-016**: la primera corrida de publish falló en una prueba que suponía una
  máquina sin node en `/usr/local/bin`. Ahora esa prueba se omite, con su razón,
  donde el hook alcanza un node. La segunda corrida quedó en verde.
- **CHG-017**: `ai-first.yml` corre también en cada push a `dev`, porque solo con
  PRs no había corrido nunca. Las acciones pasan a Node 24: `checkout@v7`,
  `setup-node@v7` y `pnpm/action-setup@v6`. La plantilla que reparte `init`
  recibe el mismo cambio, así que el CHANGELOG lo anota bajo «Sin publicar».
- Charlie movió el tag `v0.5.2` a `cc776eb`. Al empujarlo, el `pre-push` auditó
  `dev` contra el tag viejo, no el tag. No frenó nada; queda como rareza menor.

### Docs
- `docs/ADR.md`: ADR-024.
- `AGENTS.md`: la sección de ramas y la de publicar ya no dicen que el workflow
  está pendiente. Ahora dicen que avanzar `prod` con la versión subida publica.
- `docs/HANDOFF.md`: el pendiente 4 queda tachado y hay una sección nueva con el
  paso que le falta a Charlie.
- `docs/specs/README.md`: la fila de la spec.

### Validación
- typecheck → PASS (dentro de `pnpm test`)
- lint      → no ejecutado (el repo no tiene lint configurado)
- tests     → PASS, 113 / 113 por código de salida
- `audit:self` → 0 / 100 sobre el árbol
- La lógica de los pasos se ensayó en local contra el registro real.
  `actionlint` no está instalado y no se corrió. Nada se corrió en GitHub
  Actions.

### Pendiente para la siguiente sesión
- [x] ~~**Charlie configura el trusted publisher**~~ en npmjs.com. Hecho el
      2026-09-29: `HoruxDeEdfu/falcux-ai-first-package`, `publish.yml`, con los
      permisos `npm publish` y `npm stage publish`. El acceso por token sigue
      abierto a propósito, como respaldo, hasta que el flujo publique bien una
      vez.
- [x] ~~**El primer push a `prod` con este flujo**~~ terminó en verde en el
      segundo intento: la corrida 36591363141 sobre `8a413b9` pasó 112 pruebas
      con 1 omitida, el detector dio 0 / 100 y el flujo dijo «La 0.5.2 ya está
      publicada: nada que hacer». El primer intento, la corrida
      36590618023 sobre `27d19b4`, falló en `pnpm test` sin llegar a npm: una
      prueba de CHG-006 suponía que la máquina no tiene node en
      `/usr/local/bin`. Se corrigió con **CHG-016**; falta el segundo intento.
      GitHub avisa además que `checkout`, `setup-node` y `action-setup` en `@v4`
      corren sobre Node 20, que está obsoleto. No frena nada todavía.
- [x] ~~**La primera versión que publique el flujo**~~ fue la `0.5.3`, el
      mismo día: corrida 36593401445 sobre `e62e0d2`. Se verificó contra el
      registro: `latest`, el shasum `7510ef30…` y la provenance SLSA v1. El
      detalle está en `docs/HANDOFF.md`.
- [x] ~~**Tag `v0.5.3` sobre `e62e0d2`**~~: Charlie lo puso el mismo día.
- [x] ~~**Aviso al sitio por la `0.5.3`.**~~ Se envió el 2026-09-29 a
      `site-update` (el primer intento falló porque la sesión cambió de
      referencia), y contestaron el mismo día. La documentan en su `dev`
      (`1562920`); pasarla a su `prod` lo decide Charlie. Verificaron por su
      cuenta la provenance y que `init` escribe la plantilla idéntica a
      `e62e0d2`. Solo tuvieron que cambiar la guía «Auditar en local y en CI»,
      que citaba las acciones `@v4`. Su texto nunca dijo que se publicara a mano.
      Su `prod` ya sirve la `0.5.2`.
- [x] ~~**Cerrar el acceso por token en npm**~~: Charlie eligió «Require
      two-factor authentication and disallow bypass 2fa tokens» el 2026-09-29.
      No se pudo comprobar desde la terminal: `npm access` solo informa que el
      paquete es público. Queda como lo reporta la página de npm. Publicar a
      mano sigue siendo posible, con `npm publish` y el código de 2FA.
- [x] ~~**El flujo `ai-first.yml` de este repo sólo corre en `pull_request`**~~
      Resuelto con CHG-017. Su primera corrida en un push a `dev`, la
      36592563626 sobre `9dde97c`, quedó en verde: 112 pruebas y 1 omitida,
      rango `8a413b9...HEAD` en 0 / 100, y ya sin el aviso de Node 20.
- [x] ~~**La plantilla nueva viaja en el próximo PATCH.**~~ Salió en la `0.5.3`.
- [ ] **El `pre-push` con tags**: al empujar un tag, el hook recibe la ref del
      tag y audita `HEAD` contra el sha remoto del tag, no el tag. No frena nada
      útil ni inútil; se mira si molesta.

---

## 2026-09-23 (sesión 12) — Cuatro correcciones que trajo el sitio, y la 0.5.2 sale con ellas

### Resumen
Tramo de cinco commits (`74e3003`..`6772e8e`) que quedó sin cierre: cuatro
correcciones por `protocolo-cambios`, casi todas halladas por el sitio al
documentar el paquete, y el publish de la `0.5.2`. El publish salió de un commit
posterior al del bump. Esta entrada se escribió el 2026-09-28, a partir de git,
de `docs/changes/CHANGE_LOG.md` y del registro de npm.

### Las correcciones
- **CHG-011**: la ayuda y el README enseñan `npx @falcux/ai-first@latest init`.
  Sin versión, npx reutilizaba su copia en caché: a Charlie le respondió la 0.1.0
  cuando el registro ya iba en la 0.5.1. Se descartó que el CLI avise de
  versiones nuevas, porque sería una llamada de red (ADR-019).
- **CHG-012**: las skills son once y no diez, y las que asumen el ADR del
  capítulo «Gobierno del contexto» son cinco. El sitio contaba seis porque su
  `grep` encontraba «adr» dentro de «cuadran». Solo cambia prosa, incluida la de
  dos archivos dentro de `skills/`.
- **CHG-013**: el `pre-push` deja pasar el push cuando `audit` sale con 2, que es
  el código de error de uso. Antes heredaba ese código y frenaba igual que un P0,
  contra ADR-022. Cambió tanto la plantilla como la copia de este repo.
- **CHG-014**: una opción mal escrita responde con un error en español y código
  2, sin la traza de Node. `leerOpciones` traduce los tres errores de
  `parseArgs`.

### La `0.5.2` en npm
- Charlie la publicó con `npm publish` desde `prod` en `cc776eb`, el
  2026-09-23 a las 14:55:31 UTC. `latest` apunta a ella.
- El bump y el tag estaban en `0a4e831`, así que el tarball trae también
  CHG-011, CHG-013 y CHG-014. **CHG-015** lo comprobó bajando el tarball: es
  idéntico a `cc776eb`. El `CHANGELOG.md` del repo ya cuenta esos cambios. El del
  tarball conserva el texto viejo, porque el registro no deja reemplazarlo.
- `dev`, `prod` y los dos remotos quedaron en `6772e8e`.

### Lo que esto enseña
- **Lo que se publica es la punta de la rama, no el commit del bump.** Si entra
  algo entre los dos, `version-bump` se vuelve a correr antes de publicar.
- **`npm publish` no lee el `publishBranch` de pnpm.** Esa compuerta de rama solo
  existe con `pnpm publish`.
- **Un tramo sin cierre deja la cronología cinco días atrás.** Los CHG quedaron
  documentados uno por uno, pero nadie corrió `protocolo-cierre` al final.

### Validación
Corrida el 2026-09-28, al escribir esta entrada, sobre `6772e8e`:
- typecheck → PASS (dentro de `pnpm test`)
- lint      → no ejecutado (el repo no tiene lint configurado)
- tests     → PASS, 107 / 107 por código de salida
- `audit:self` → 0 / 100, por código de salida

### Pendiente para la siguiente sesión
Siguen los de las sesiones 7 a 10. El de la sesión 11, publicar la `0.5.2`, se
cierra acá. Se suman:
- [x] ~~**Mover el tag `v0.5.2` de `0a4e831` a `cc776eb`**~~ Charlie lo movió el 2026-09-29, que es el commit que se
      publicó. Lo hace Charlie; la skill nunca toca tags. Ojo: `version-bump`
      arranca desde el último tag, así que hay que moverlo antes del próximo bump.
- [x] ~~**Avisar al sitio por la `0.5.2`.**~~ Se envió el 2026-09-28 a la
      sesión `site-update`, que contestó el mismo día. Lo documentaron en su
      `dev` (`ca8cd82`); pasarlo a su `prod` lo decide Charlie. Probaron la
      versión publicada por su cuenta: CHG-013 y CHG-014 se comportan como dice
      el aviso. **CHG-008 sí les afectaba**, al revés de lo que se había dado
      por hecho en la sesión 11: su página de verificaciones decía que los
      archivos sin extensión no se podían declarar. Ya está corregida. Su botón
      de portada usaba `@latest init` desde el 2026-09-23. CHG-009 y CHG-012 no
      les pidieron cambios.

---

## 2026-09-23 (sesión 11) — La 0.5.2 sale a `dev`, y el sitio corrige una suposición nuestra

### Resumen
Tramo corto después del cierre de la sesión 10: el bump a la `0.5.2` con su tag,
el aviso al sitio, y CHG-010 al recibir su respuesta, que corrigió un dato que
este repo afirmaba sin poder verificarlo.

### La `0.5.2`
- PATCH: dos correcciones del detector (CHG-007, CHG-008) y una de documentación
  distribuida (CHG-009). Ninguna funcionalidad nueva.
- El commit de CHG-009 lleva prefijo `docs:`, que la tabla de `version-bump`
  manda a «ninguno». Se contó como PATCH igual, porque acá `skills/` **viaja en
  el tarball**: el prefijo describe la naturaleza del cambio, no su alcance de
  distribución.
- `dev` y el tag `v0.5.2` en `0a4e831`. **Sin publicar**: `prod` sigue atrás y el
  publish lo decide Charlie.

### CHG-010: el capítulo de los hooks era otro
- Desde la sesión 9 el handoff decía que «Gobierno del contexto» enumera tres
  capas y llama «hooks» a la tercera. **Era falso cuando se escribió**, y viajó
  en los dos avisos al sitio pidiéndoles revisar el capítulo equivocado.
- Lo correcto, según ellos: los hooks del agente los enseña **«Skills, hooks y
  gestión de contexto»**, y ahí son **capa 2**. «Gobierno del contexto» ya decía
  «hook local e integración continua» y no tenía nada que arreglar.
- Corregido en el handoff y anotado en `AGENTS.md`, que ahora nombra los dos
  capítulos: es el que hay que mirar el día que entre el hook de agente.
- Ellos retiraron de su capítulo la afirmación de que los hooks eran
  «específicos de Claude Code» —lo mismo que ADR-022 midió por su cuenta— y
  añadieron una nota de que el hook del paquete es de git.

### Lo que esto enseña
- **Cuando el aviso depende de lo que diga el otro repo, se pregunta, no se
  afirma.** Desde acá no se puede leer el manual, y eso se sabía.
- **Un aviso no está recibido hasta que contestan.** El de la `0.5.1` se dio por
  entregado y su sesión destinataria se cerró sin leerlo; se procesó al día
  siguiente junto con el segundo.
- **El verificador de fuera vuelve a encontrar lo que el de dentro no busca**,
  como en CHG-004: verificaron la `0.5.1` contra el registro por su cuenta en vez
  de fiarse del aviso.

### Validación
- typecheck → PASS (dentro de `pnpm test`)
- lint      → no ejecutado (el repo no tiene lint configurado)
- tests     → PASS, 103 / 103 por código de salida
- `audit:self` → 0 / 100, por código de salida

### Pendiente para la siguiente sesión
Siguen los de las sesiones 7 a 10. Además:
- [ ] **Publicar la `0.5.2`**: `prod` está en `145e5bf` y `dev` en la punta con
      el tag puesto. Al publicar, avisar al sitio para que cambien el número; ya
      confirmaron que esa versión no les obliga a nada más.
- [ ] El pendiente del hook de agente gana destino: su capítulo es «Skills,
      hooks y gestión de contexto», no «Gobierno del contexto».

---

## 2026-09-23 (sesión 10) — Dos correcciones encadenadas: la barrera del publish y el filtro de rutas

### Resumen
Sesión de mantenimiento. Se cerró el pendiente de `publish-branch` (CHG-007) y,
al hacerlo, el detector destapó un defecto suyo que se corrigió a continuación
(CHG-008, ADR-023). Sin funcionalidad nueva: las dos son correcciones.

### CHG-007: la barrera del publish se muda antes de que deje de leerse
- `publish-branch=prod` vivía en el .npmrc y estaba condenada por los dos lados:
  npm avisaba en cada corrida que no reconoce esa clave, y **pnpm 11 restringe
  ese archivo a autenticación y registro**. Lo segundo es lo grave: la
  comprobación habría desaparecido **en silencio**, y es lo único que impide
  publicar desde `dev` por descuido.
- Ahora es `publishBranch: prod` en `pnpm-workspace.yaml`, sin clave «packages»
  porque esto no es un monorepo. El .npmrc se borró: no le quedaba contenido.
- Verificado corriéndolo sobre un paquete de mentira en un repo desechable, con
  el archivo real de este repo y **sin tocar `@falcux`**: desde `dev`, pnpm
  aborta con `ERR_PNPM_GIT_NOT_CORRECT_BRANCH`. Y `pnpm install` se comporta
  igual, que era el único riesgo de meter ese archivo acá.
- ADR-007 no ganó fila: la decisión —publicar sólo desde `prod`— no cambió;
  cambió el archivo que la hace cumplir.

### CHG-008: el detector no dejaba declarar sus propios archivos de configuración
- Lo destapó CHG-007. Con el .npmrc borrado y **declarado** en el documento de
  cambio, el check 3 lo cobró igual: `pareceRuta` cerraba exigiendo «/» o una
  extensión conocida, y los archivos tocados los da git, que no tiene esa
  limitación. Un P1 **imposible de apagar haciendo lo correcto**, que es el mismo
  defecto por el que ADR-022 descartó `PostToolUse`. Acá afecta a `LICENSE`,
  `.gitignore` y `.nvmrc`.
- **La medición decidió el diseño, no la preferencia.** La opción obvia —una
  lista blanca de nombres conocidos para los dos checks— se descartó al medirla
  contra este repo: `docs/ADR.md` cita el `.zshrc` de una máquina en una
  analogía y el .npmrc que CHG-007 acababa de borrar, así que habría producido
  dos P2 sobre un documento **que se agrega y no se edita**. El hallazgo no
  habría tenido arreglo.
- La salida fue ver que los dos checks nunca hicieron lo mismo con las
  referencias: en el 3 una ruta **excusa** un archivo tocado —y tiene que
  coincidir exacto con él—; en el 4 **acusa** con un P2. `pareceRuta` gana
  `permitirSinExtension` y **sólo el check 3 la activa** (ADR-023).
- Tres pruebas: el caso real del .npmrc, la contraparte —que el filtro más laxo
  siga sin excusar lo no declarado— y una que fija que el check 4 no cambió,
  con el `.zshrc` como caso.

### Lo que esto enseña
- **Antes de elegir una regla del detector, medir qué cobraría hoy.** Unos
  `grep` sobre los artefactos reales descartaron la solución que parecía obvia y
  señalaron la que no se veía.
- **Un documento que no se edita es una restricción de diseño**, no sólo una
  convención de proceso: una regla nueva tiene que poder convivir con lo que el
  ADR ya dice, porque el ADR no se va a acomodar.
- **Dos consumidores del mismo filtro no tienen por qué querer lo mismo.**
  Compartían `pareceRuta` desde el principio y nadie había preguntado si debían.
- Es la segunda sesión seguida en que **un cambio destapa el siguiente**: el
  hook rompió un push y eso dio CHG-006; el .npmrc borrado dio CHG-008.

### Validación
- typecheck → PASS (dentro de `pnpm test`, que compila con `tsc`)
- lint      → no ejecutado (el repo no tiene lint configurado)
- tests     → PASS, 103 / 103 por código de salida. Tres pruebas nuevas.
- `audit:self` → 0 / 100, por código de salida. Con CHG-008 abierto, el check 3
  pasó sobre el mismo árbol donde con CHG-007 daba P1: es la comprobación de que
  la corrección resuelve el caso real.
- La barrera del publish, corrida de verdad desde una rama que no es `prod`.

### Pendiente para la siguiente sesión
Siguen los de las sesiones 7 a 9 menos `publish-branch`, que se cierra acá. Se
le suma:
- [x] ~~**El molde del documento de cambio dice a medias cómo lo lee el
      detector.**~~ Charlie lo resolvió el mismo día: **CHG-009**. La frase ya
      nombra los archivos sin extensión. Como toca `protocolo-cambios`, el aviso
      de la próxima versión al sitio lo lleva.

---

## 2026-09-22 (sesión 9) — El hueco 5, cerrado: el detector corre solo

### Resumen
Se cierra el último hueco del mapa de cinco. `init` escribe el punto de control
—un hook de `pre-push` y un flujo de integración continua— y este repo lo adoptó
el mismo día. Pasó por `protocolo-features` con la spec
`docs/specs/punto-de-control.md` como contrato, escrita en la misma sesión.

### El enunciado del hueco no sobrevivió a revisarlo (ADR-022)
Charlie pidió comprobar si los hooks debían ir en el paquete antes de
implementarlos. Se revisó con `criterio` y el enunciado —«falta el hook de
PostToolUse y Stop»— cayó por dos razones verificadas, no supuestas:

- **Los hooks quedaron fuera del estándar Agent Skills.** `.agents/skills/` lo
  leen cuatro agentes además de Claude Code (ADR-008); los hooks no los lee
  nadie más que quien los define, y cada herramienta trae su formato —Codex
  estabilizó los suyos en la v0.124.0 con los mismos nombres pero en otro
  archivo; OpenCode no admite hooks de shell, sino plugins de TypeScript—.
  Entregar «el hook» eran cuatro adaptadores propietarios.
- **`PostToolUse` corre sin commit**, y ahí la anotación `ai-first: sin-decision`
  no se puede leer. Habría cobrado P1 en cada edición de una superficie de
  decisión sin dejar forma de silenciarlo. Un detector que no se puede callar
  cuando tiene razón se desactiva, y se lleva los otros cuatro checks.

Lo que sí faltaba no dependía de ninguna herramienta: la spec §7 diseñó los
códigos de salida para un hook local y para integración continua, y el paquete
no entregaba ninguno de los dos.

### `pre-commit` también se cayó, al escribir la spec
La primera recomendación de la sesión fue `pre-commit`, y duró hasta redactar el
alcance: arrastra el mismo defecto que `PostToolUse`, porque el commit tampoco
existe todavía. **`pre-push`** es el punto correcto —los commits ya están
escritos, el rango es el que se publica y `--base` ya estaba implementado para
eso—. Escribir la spec sirvió exactamente para lo que sirve.

### Lo implementado
- `plantillas/pre-push` y `plantillas/ai-first.yml`, como archivos y no como
  cadenas incrustadas, declarados en `files` del manifiesto.
- `src/git.ts` gana `hooksPathConfigurado` y `fijarHooksPath`. `init` toca por
  primera vez la configuración **del repo** —nunca la global— y sólo si estaba
  vacía: un `core.hooksPath` de husky o lefthook se reporta como sugerido, que
  es ADR-003 aplicado a algo que no es un archivo.
- `src/init.ts` escribe los dos archivos y los informa; `src/cli.ts` gana
  `--sin-hook`, `--sin-ci` y `--hook-local`, con su ayuda.
- `--hook-local` lo pidió Charlie sobre la recomendación de entregar sólo
  `.githooks/`: escribe en `.git/hooks/` y no toca la configuración.

### Este repo adoptó su propio hook, y ahí apareció el límite
`ai-first init --enlazar --sin-entrevista` saltó los doce ítems que ya existían
y escribió sólo los tres del punto de control. Pero **la plantilla no sirve para
el repo del paquete**: busca el paquete instalado, y este repo *es* el paquete,
con su detector en `dist/`. Con la plantilla tal cual, el hook habría avisado de
que no se encuentra y habría dejado pasar todo. Los dos archivos de acá llevan
la diferencia anotada arriba; `init` no los volverá a tocar porque nunca
sobreescribe. Es un caso de uno y no entra en lo que se reparte.

### El detector cazó dos cosas antes que nadie
Primera vez en dos sesiones que encuentra algo antes que quien escribía, y las
dos mientras se escribía el feature que existe para que eso pase siempre:

1. **Dos P2 al redactar el hueco 5**, por poner entre acentos graves los archivos
   de configuración de Claude Code y de Codex, que son de otras herramientas.
2. **Un P2 dormido que despertó al crear `.github/workflows/`**: una mención del
   handoff al publish.yml que sigue sin escribirse. La regla de `AGENTS.md`
   esperó cinco días a que alguien creara esa carpeta. La regla se amplió con
   este caso: no es sólo «rutas de otro repo», es **cualquier ruta que acá no
   existe**, incluidas las que este repo todavía no ha escrito.

### Validación
- typecheck → PASS (dentro de `pnpm test`, que compila con `tsc`)
- lint      → no ejecutado (el repo no tiene lint configurado)
- tests     → PASS, 99 / 99 por código de salida. Ocho pruebas nuevas, incluida
  una de extremo a extremo que empuja a un remoto de verdad y comprueba que un
  P0 frena el push y que `--no-verify` lo deja pasar.
- `audit:self` → 0 / 100, por código de salida.
- El hook, corrido a mano contra `origin/dev`: rango correcto, aviso y salida 0.

`test-fix` corrigió cinco fallas en dos rondas, todas mecánicas y sin una sola
pregunta de negocio: tres listas `deepEqual` que no conocían los archivos nuevos,
una aserción propia que buscaba `--estricto` en todo el hook cuando aparece en un
comentario, y un `node $CLI` sin comillas —la ruta de este repo tiene espacios—.

### Pendiente para la siguiente sesión
Sigue todo lo de las sesiones 7 y 8 menos el hueco 5. Se le suma:
- [ ] **El hook de agente**, que es lo que queda de la tercera capa: un
      adaptador opcional sobre `Stop` —el «hook de cierre» que la spec del
      paquete ya nombra al explicar `--registrar`—, empezando por Claude Code sin
      prometer las otras cuatro herramientas. No es urgente: el `pre-push` ya
      cubre el momento en que los cinco checks tienen sentido.
- [ ] **El `--hook-local` no tiene quien lo pruebe en un repo real.** Existe por
      pedido y con su prueba, pero nadie lo ha usado todavía.
- [ ] El pendiente 4 del handoff toca ahora lo mismo que este feature: el
      workflow de publish viviría al lado del de auditoría, y `publish-branch` de
      `.npmrc` —que npm va a retirar— se resolvería con el mismo `pre-push`.

---

## 2026-09-22 (sesión 8) — CHG-005: el handoff se contradecía a sí mismo

### Resumen
Sesión de estado. Charlie pidió el estado del proyecto; al contrastar la lista
de huecos con lo que el detector demuestra al correr aparecieron dos desfases en
`docs/HANDOFF.md`, que es el archivo que este repo manda leer al empezar. Se
corrigieron por `protocolo-cambios`, flujo corto, abierto y cerrado el mismo día.
Sin cambios de código.

### El estado, verificado antes de reportarlo
- `dev`, `prod` y `origin/prod` en `939ed7b`: la misma punta. Árbol limpio.
- `@falcux/ai-first@0.4.0` en npm, con `latest` apuntando ahí.
- `docs/changes/pending/` vacío: ningún CHG abierto al empezar.
- 91 pruebas en verde y `audit:self` en 0 / 100.

### CHG-005: dos desfases de prosa en el handoff
- **Los huecos 3 y 4 se describían como abiertos.** El 3 en futuro —«Construir
  el detector de entropía»— y el 4 cerrando con «Falta el código», cuando los
  dos están hechos y publicados desde la `0.1.0`: `src/verificaciones/` tiene un
  archivo por check y `src/ai-first-md.ts` lee el contrato. Ahora los cuatro
  cerrados se leen como cerrados y sólo el 5, los hooks, sigue abierto.
- **El párrafo de apertura contaba diez skills.** Son once desde que
  `protocolo-arranque` llegó con la `0.4.0`. `AGENTS.md` y `README.md` ya decían
  once; el desfase era sólo del handoff.
- **Lo que no se tocó**, a propósito: las dos menciones de «10 skills» de las
  líneas 339 y 456, dentro de entradas fechadas del 2026-09-18 que narran qué se
  contó ese día. Misma regla que en CHG-003 dejó viva la transcripción del
  prompt: el dato viejo en pasado es registro, no error.
- El enunciado del hueco 3 traía un matiz cierto que no se perdió al tacharlo:
  ninguna skill declara `allowed-tools` todavía. Ahora dice además por qué —el
  ejecutable es el comando, no la skill—, en vez de quedar como pendiente mudo.

### Lo que esto enseña
- **El mismo documento se contradecía y nadie lo vio.** Su línea 871 dice «Sólo
  el 5» desde el cierre de la sesión 7, mientras la lista de arriba seguía
  pidiendo construir el detector. Un archivo que crece por el final deja de ser
  coherente por el medio.
- **Cuarta vez del mismo patrón**, tras la `0.1.2`, la `0.2.1` y CHG-004: prosa
  que afirma un estado que cambia más tarde que ella. La variante nueva es de
  estado interno y no de publicación, así que la regla es más ancha de lo que
  CHG-004 la dejó escrita: no es sobre el publish, es sobre cualquier texto que
  describa algo que todavía se mueve.
- **Cerrar un hueco incluye tachar el hueco.** Los huecos 1 y 2 se tacharon en el
  mismo commit que los cerró; el 3 y el 4 se cerraron con código y nadie volvió
  a la lista. Lo hecho se anota donde estaba lo pendiente.
- **El detector sigue sin poder cazar esto.** Es la segunda vez, después de
  CHG-003: el check 4 verifica que las rutas existan, no que la prosa diga la
  verdad. El pendiente de la sesión 7 sobre nombres propios gana un caso.

### Validación
- typecheck → PASS (va dentro de `pnpm test`, que compila con `tsc`)
- lint      → no ejecutado (el repo no tiene lint configurado)
- tests     → PASS, 91 / 91 por código de salida
- `audit:self` → 0 / 100. Con el CHG abierto el check 3 se activó y pasó: lo
  tocado fue lo declarado. Al cerrarlo volvió a omitirse, que es lo correcto.

### Pendiente para la siguiente sesión
Los de la sesión 7 siguen vigentes; ninguno se cerró acá. Se les suma:
- [ ] **Revisar si el handoff tiene más prosa desfasada.** Esta sesión corrigió
      lo que salió de responder una pregunta, no de auditar el archivo. Tiene más
      de novecientas líneas y crece por el final; nadie lo ha leído entero contra
      el estado real desde que se escribió.

---

## 2026-09-21 (sesión 7) — El arranque de un proyecto entra al paquete: el hueco 2, cerrado

### Resumen
El paquete cubría desde que el repo existía y estaba documentado; la mitad de
arriba del ciclo —definir el producto, decidir el stack, escribir PRD,
arquitectura y specs— vivía en las instrucciones de un proyecto de Claude
Desktop que entregaba un `.zip` para pegar a mano. Esta sesión la migra entera,
sin romper la regla de que el paquete corre sin modelo ni red. Pasó por
`protocolo-features` con la spec `docs/specs/arranque-de-proyecto.md` como
contrato, escrita en la misma sesión.

### La frontera (ADR-019)
- **El comando prepara el terreno y verifica; la skill define y escribe.** El
  modelo que ejecuta la skill es el que el adoptante ya tiene abierto, así que el
  paquete entrega el procedimiento y nunca la inferencia. Fue lo que permitió
  migrar el flujo sin meterle una llave de API al detector.
- `skills/protocolo-arranque/` es la undécima skill: dos fases, como el prompt de
  origen —descubrimiento con benchmark, cuestionamiento sin límite y postura
  propositiva; luego los artefactos desde los templates del paquete, en el repo
  y no en un adjunto—. Su `references/artefactos-por-perfil.md` dice qué sale
  para cada perfil.
- Los ocho `templates/` dejan de ser «manuales»: ésta es la skill que los
  consume. El README y la ayuda de `init` decían lo contrario.

### La entrevista (`src/entrevista.ts`, `src/adaptacion.ts`, `src/cli.ts`)
- Once preguntas con valor por defecto: nombre, fase, perfil, comandos de
  verificación, tipos y lint, agentes en paralelo, manifiesto de versión,
  secuencia de implementación y una confirmación por zona sugerida.
- Las preguntas son **datos**, no llamadas a la terminal: `entrevistar` recibe
  cómo leer, así que la suite la corre entera sin TTY.
- Un proyecto sin documentación se entrevista solo; uno que ya la trae recibe la
  oferta y por defecto la salta. Es el caso de Charlie, que llega con su `docs/`
  ya escrita. `--entrevista` fuerza, `--sin-entrevista` calla, y sin terminal
  interactiva no se pregunta nunca.
- El escaneo aprendió a deducir tres cosas más —comando de tipos, de lint y el
  archivo de la versión— porque una pregunta sin valor por defecto se contesta
  mal.

### Las marcas como manifiesto (ADR-020)
- `ponerBloqueAgents` se generalizó a `ponerBloqueMarcado`, con un encabezado
  bajo el cual insertar la primera vez. La adaptación de cada skill va entre
  `<!-- ai-first:inicio -->` y `<!-- ai-first:fin -->`, dentro de su sección
  «Adaptación a tu proyecto».
- **El bloqueador no era tal.** La spec del `init` completo dejó fuera la
  entrevista porque «reescribir una skill obliga a saber qué escribió la
  herramienta», y eso pedía `.ai-first/manifest.json`. Las marcas ya respondían
  esa pregunta desde ADR-018; generalizarlas costó una función.
- **Una skill enlazada no se adapta nunca**, y se reporta como sugerida:
  escribir ahí cambiaría `skills/`, que es la fuente publicada y la que el sitio
  sirve por raw link. Verificado con una prueba que compara la fuente antes y
  después.

### `git init` (ADR-021)
- Una carpeta sin `.git` se inicializa y el comando sigue, en vez de salir con 2.
  Una carpeta que no existe sigue siendo error de uso. Supera esa regla de
  ADR-003; la prueba vieja se reemplazó por dos.

### El perfil, en el contrato (`src/ai-first-md.ts`)
- `perfil: { producto, repositorio }`, opcional y dentro del formato 1. Un valor
  desconocido es error de formato: adivinarlo mal es peor que no tenerlo.
- Decide qué skills se instalan —una API deja de recibir las tres de UX— y qué
  artefactos pide el arranque.

### El CHANGELOG (`CHANGELOG.md`)
- Pendiente arrastrado desde la sesión 5. Reconstruido desde los ocho tags y las
  fechas reales de npm. Deja constancia de que la `0.1.4` tiene tag y no llegó
  al registro: la `0.2.0` salió el mismo día y la incluye.

### Dos hallazgos de la prueba a mano
- **Ctrl+D o la entrada agotada a media entrevista** mataban el comando con un
  stack trace de Node. Ahora sale un mensaje de una línea que dice qué quedó
  escrito. Se vio corriendo el binario bajo un pseudo-terminal; ninguna prueba
  lo habría cazado.
- El bloque escrito dejaba debajo la lista genérica de la skill, que ya
  respondía. No se puede borrar —está fuera de las marcas—, así que el bloque
  cierra diciendo qué relación tienen.

### CHG-003: el nombre de la metodología estaba a medias
Charlie leyó la skill nueva y vio que citaba «Blueprint AI-First». El renombre a
**Falcux AI-First** estaba decidido y registrado en la sección «Naming» del
handoff desde antes del primer publish, pero nunca se aplicó a lo que se
distribuye: nueve menciones del nombre viejo en ocho archivos, cinco de ellos
`SKILL.md` publicados. Fue por `protocolo-cambios`, flujo completo, y se cerró
el mismo día; el resumen está en `docs/changes/CHANGE_LOG.md`.

Dos cosas no se tocaron a propósito: la transcripción del prompt de origen en la
spec, que es cita literal y ganó una nota, y la línea del handoff que registra el
renombre. El detector cobró P1 mientras el CHG estuvo abierto, porque el árbol
traía además todo el feature sin commitear: el check 3 tenía razón, y se apagó
al cerrar el cambio.

### CHG-004: el CHANGELOG salió diciendo que la versión no estaba publicada
Lo encontró la sesión del sitio al verificar el aviso, leyendo el tarball. La
cabecera del CHANGELOG pedía fechar cada versión el día que sale a npm, y eso no
se puede cumplir: el tarball se construye en el publish con lo que ya hay en
disco. Ahora la entrada se fecha en el commit del bump y `version-bump` lo
enseña en su Paso 5. Tercera vez que muerde el mismo patrón, después de la
`0.1.2` y la `0.2.1`: prosa que afirma un estado que cambia más tarde que ella.

**Charlie decidió que no sale una `0.4.1` por esto.** El defecto vive en un
archivo que casi nadie abre dentro del tarball y no afecta a ningún
comportamiento; el de la `0.2.1` estaba en el README, que es lo primero que se
ve en npm. La corrección viaja con el próximo bump.

### El renombre se completa en los dos repos
Charlie resolvió la decisión de producto que el sitio había dejado anotada: la
metodología se llama **Falcux AI-First** también en el manual. Se le informó a
`update_package` para que corrija sus menciones, con tres advertencias que salen
de haberlo hecho acá: buscar las tres variantes y no una, no corregir las citas
literales de documentos históricos ni la línea que registra el renombre, y
generar el volcado para modelos después del cambio y no antes.

### Validación
- typecheck → PASS (lo corre `pnpm test` antes de la suite)
- lint      → no ejecutado (no hay script)
- tests     → PASS por exit code, 91/91 (70 → 91)
- audit:self → 0 / 100. En el camino dio 20 por el P1 de dos superficies de
  decisión sin ADR, que es lo previsto, y 8 por un P2 real: el ADR mencionaba
  entre acentos graves un archivo que sólo existía como alternativa descartada.
  El detector cazó su propia regla.
- A mano: `init --enlazar` sobre este repo sigue reportando todo saltado sin
  cambiar un byte; y la entrevista completa sobre dos carpetas vacías deja
  repos que auditan en 0 / 100.

### Pendiente para la siguiente sesión
- [x] ~~**Avisar al sitio**~~. Enviado el mismo día a la sesión
      `update_package`, una vez y con las tres cosas juntas: once skills en vez
      de diez, el capítulo «Gobierno del contexto» que gana un protocolo
      anterior a los tres que describe, y el nombre de la metodología en cinco
      `SKILL.md` (CHG-003), por si su prosa arrastra el viejo. Ninguna ruta se
      movió, así que no les bloquea nada.
- [x] ~~**Publicar la `0.4.0`**~~. Charlie avanzó `prod` a `2b914b1` y publicó
      el mismo día a las 20:55 UTC. Verificado contra el registro: `latest` en
      `0.4.0`, shasum coincidente y `npx` sobre una carpeta vacía deja un repo
      que audita en 0 / 100. Detalle en `docs/HANDOFF.md`.
- [ ] **Distribuir las skills con las marcas ya puestas**, con su lista genérica
      dentro, para que la entrevista la sustituya en vez de duplicarla. Hoy se
      resuelve con una línea de cierre en el bloque. Tocaría las once skills,
      tres de ellas con aviso al sitio.
- [ ] **El criterio 7 de la spec**: lo que `protocolo-arranque` produce se
      verifica contra un proyecto real la primera vez que se use. Es una skill,
      no código, y ninguna prueba la cubre.
- [ ] **El detector no vigila nombres propios.** CHG-003 sobrevivió a todos los
      `audit:self` en 0 porque el check 4 comprueba que las rutas existan, no
      que los términos sean los vigentes. Vigilarlo pediría una lista de
      términos en el contrato: es un feature, no un cambio.
- [ ] El workflow de publish (pendiente 4 del handoff). Van siete versiones a
      mano.
- [ ] Los hooks (hueco 5), único que queda del mapa de cinco.
- [ ] `publish-branch` de `.npmrc`: npm avisa que dejará de tolerar la clave.

## 2026-09-21 (sesión 6) — Sale la `0.2.1`, y la sesión de npm en la máquina estaba caducada

### Resumen
Sesión de estado y publish, sin cambios de código. Charlie publicó la `0.2.1`
desde `prod` (`469b27b`, la misma punta que `dev`). El primer intento murió con
un 404 en el PUT que no era del paquete sino de la autenticación: el token de
`~/.npmrc` había caducado y `npm whoami` daba 401. Con `npm login` por la vía
web salió al segundo intento.

### El publish (`docs/HANDOFF.md`)
- `@falcux/ai-first@0.2.1` en npm a las 16:36 UTC; `latest` apunta a ella.
  El shasum del registro (`1b227dde…`) es el mismo que imprimió el publish.
- El README publicado ya lleva el badge y no el número: es lo que CHG-002
  arregló y lo único que cambia para el adoptante respecto a la `0.2.0`.
- `npx @falcux/ai-first@0.2.1 --help` desde una carpeta vacía responde con
  salida cero.
- Handoff: sección «La `0.2.1` sale a npm», con el 404 explicado para la
  próxima, junto al 409 de la `0.1.3`. El aviso de la `0.2.0` ya había llegado
  al sitio (dos veces); queda anotado.

### `--version` (`src/cli.ts`, `test/cli.test.ts`, `docs/specs/version-flag.md`, `README.md`)
- Hallazgo de la sesión del sitio al verificar la `0.2.1`: `--version` moría
  con `ERR_PARSE_ARGS_UNKNOWN_OPTION`. Charlie pidió agregarlo; pasó por
  `protocolo-features` con spec corta en `docs/specs/`.
- `--version` y `-v` imprimen la versión del `package.json` del paquete,
  leída en ejecución desde el módulo como `init` resuelve `skills/`; ganan a
  cualquier comando y salen con 0. `--help` la lista.
- Primera prueba que ejecuta el binario compilado de punta a punta: 67 → 70.
- `src/cli.ts` es superficie de decisión y no hubo decisión: el commit lleva
  `<!-- ai-first: sin-decision -->`. En modo árbol `audit:self` da el P1
  hasta el commit, como está previsto.
- El sitio también reportó que su panel mostraba una captura anterior al
  publish como «salida real de la 0.2.0»; ya lo corrigió por su lado. Quedó
  anotado en el handoff.

### Validación
- typecheck → PASS (lo corre `pnpm test` antes de la suite)
- lint      → no ejecutado (no hay script)
- tests     → PASS por exit code, 70/70
- audit:self → 0 / 100 con el árbol limpio; 20 (1 P1, `src/cli.ts` sin fila
  de ADR) con el `--version` sin commit, que es lo esperado

### Versión
- 0.2.1 → 0.3.0, MINOR confirmado por Charlie: `--version` es una opción
  nueva del CLI, compatible. Único manifiesto, `package.json`. Tag y publish
  son suyos; la `0.3.0` estrena el `--version` y es la candidata para
  estrenar también el workflow de publish, si llega antes.

### Pendiente para la siguiente sesión
- [x] ~~Publicar la `0.3.0` y avisar al sitio~~. Publicada por Charlie el
      mismo día a las 19:18 UTC desde `prod` en `13c3f1f`; aviso enviado una
      vez a `update_package`. El primer intento salió como `0.2.1` porque
      `prod` se había avanzado antes del commit del bump: npm lo rechazó
      («cannot publish over previously published versions») y no subió nada.
- [ ] El tag `v0.3.0` sobre `13c3f1f`: al escribir esto no estaba en `origin`.
      Lo pone Charlie.
- [x] ~~El tag `v0.2.1` sobre `469b27b`~~. Puesto y en `origin` el mismo día,
      a pedido de Charlie, en `301ab84`.
- [x] ~~Mandar al sitio el aviso de la `0.2.1`~~. Enviado el mismo día a la
      sesión del sitio, `update_package`, una vez. La sesión `init-completo`,
      que hizo el bump, lo tenía como pendiente; se le avisó para que no lo
      duplicara, y confirmó que no salió otro.
- [ ] El workflow de publish (pendiente 4 del handoff). Ya son seis versiones
      a mano, y ésta costó un login: con trusted publishing no habría token
      que caducar.
- [ ] npm avisa que `publish-branch` de `.npmrc` es una clave que no conoce y
      que dejará de tolerarla en su próxima mayor. La lee pnpm, que es quien
      la respeta; conviene vigilar si al subir de npm el aviso pasa a error.
- [ ] Los de la sesión 5 siguen en pie: el CHANGELOG del paquete, los
      hallazgos del detector, las divergencias de `protocolo-cierre`, la
      entrevista de `init` y los hooks.

## 2026-09-18 (sesión 5) — CHG-002: la versión sale del README; se registra la `0.2.0`

### Resumen
Charlie avanzó `prod` y publicó la `0.2.0` entre la sesión 4 y ésta. Al revisar
el estado del paquete apareció el README diciendo `0.1.3`, por segunda vez en
dos días. `criterio` dio el veredicto —un número a mano en el README no es
buena práctica; el badge sí es convención— y el cambio fue por
`protocolo-cambios` como CHG-002. Misma sesión que la 4, no limpia: la skill lo
pide y se anotó al clasificar; el riesgo era bajo por ser prosa.

### CHG-002 (`README.md`, `skills/version-bump/SKILL.md`, `docs/HANDOFF.md`)
- README: badge de npm bajo el título, cabecera sin número, tabla «Qué hay»
  por estado. Todo lo que decía «en `dev` para la 0.2.0» ya viajaba en el
  tarball publicado.
- `version-bump`, sección «Mostrar la versión»: cubre el README —badge, no
  número; el detalle de cada versión al CHANGELOG—. No es de las tres skills
  que asumen el capítulo de gobierno; la ruta no se mueve.
- Handoff: sección «La `0.2.0` sale a npm». Verificado bajando el tarball del
  registro: idéntico a `npm pack` sobre `7baf51b` salvo el `package.json`
  normalizado por pnpm, que es por lo que el shasum no coincide.
- Resumen en `docs/changes/CHANGE_LOG.md`; el CHG salió de `pending/`. El
  check 3 estuvo activo mientras el CHG existió y aprobó el alcance.

### Validación
- typecheck → PASS (lo corre `pnpm test` antes de la suite)
- lint      → no ejecutado (no hay script)
- tests     → PASS por exit code, 67/67 (sin cambios en `src/` ni `test/`)
- audit:self → 0 / 100, con el CHG en `pending/` y después de retirarlo

### Versión
- 0.2.0 → 0.2.1, PATCH confirmado por Charlie: el README publicado en la
  `0.2.0` es un defecto ya distribuido, como lo fue el de la `0.1.2`. Tag y
  publish son suyos.

### Pendiente para la siguiente sesión
- [ ] Publicar la `0.2.1` desde `prod` y poner el tag; avisar al sitio de la
      `0.2.0` y de la `0.2.1`, como en cada publish.
- [ ] Los de la sesión 4 siguen en pie: el workflow de publish (pendiente 4,
      que habría evitado que esta versión también saliera a mano), el
      CHANGELOG del paquete, los hallazgos del detector, las divergencias de
      `protocolo-cierre`, la entrevista de `init` y los hooks.

## 2026-09-18 (sesión 4) — El `init` completo: el repo se configura con su propio comando

### Resumen
`init` pasa de escribir dos archivos a configurar el repo entero: skills,
estructura de `docs/`, `alcance.spec` y el bloque de `AGENTS.md`. Primer
feature que pasa entero por `protocolo-features`, con la spec
`docs/specs/init-completo.md` como contrato. Sesión delegada por Charlie desde
otra sesión de Claude Code; la pre-implementación ya estaba en la spec.

### El feature (`src/init.ts`, `src/cli.ts`, `test/init.test.ts`)
- `iniciar` instala skills en `.agents/skills/` desde la carpeta `skills/` del
  paquete, resuelta con `import.meta.url`: copia por defecto, enlace simbólico
  relativo con `--enlazar`; las cinco sin interfaz por defecto, `--skills todas`
  o una lista. Salta entera la que exista. Crea `.claude/skills` sólo si no hay
  nada en su sitio; un directorio real se reporta y se deja.
- Crea `docs/SESSION_LOG.md`, `docs/changes/CHANGE_LOG.md` y
  `docs/changes/pending/.gitkeep` con las cabeceras del manual. Por eso el ADR
  nuevo va siempre a `docs/ADR.md` (pregunta abierta 1 de la spec, decidida).
- El `AI-FIRST.md` que escribe declara `alcance.spec` y `agents: AGENTS.md`;
  en uno que ya existía no toca nada y sugiere la línea, salvo que ya esté.
- `AGENTS.md`: bloque entre `<!-- ai-first:inicio -->` y `<!-- ai-first:fin -->`
  con las skills instaladas, cuándo se invoca cada una y la tabla de
  equivalencias. Crea, añade al final o reemplaza el interior; una sola marca
  es error antes de escribir nada.
- Reporte por ítem: escrito, saltado o sugerido. Los errores de uso se
  detectan antes de tocar disco. 61 → 67 pruebas, una por criterio de la spec.
- Un bug cazado por la prueba del criterio 3: el enlace relativo calculado
  sobre rutas textuales nace roto cuando la raíz vive bajo un enlace (`/var`
  → `/private/var` en macOS). Se calcula entre rutas reales.

### El criterio 1, sobre este repo
- Gesto humano de una vez: la sección «Cómo se trabaja acá» de `AGENTS.md`
  ganó las marcas a mano. La prosa propia del repo —primer adoptante, las de
  UX no aplican, `criterio` es carpeta real, specs en `docs/specs/`, sin base
  de datos— quedó fuera de las marcas; adentro, lo que el comando genera. Los
  dos matices que la tabla a mano tenía y el bloque no —el CHG aunque sea
  flujo corto, el cierre otra vez si hubo más trabajo— fueron al bloque.
- `node dist/src/cli.js init --enlazar`: doce ítems saltados, `AGENTS.md`
  escrito, salida 0, `git status` sólo con `AGENTS.md`. Segunda corrida: trece
  saltados y `git status` sin cambios.

### Docs
- ADR-018, en el mismo commit que el código (lección de CHG-001): las cinco
  decisiones validadas en la spec y sus alternativas.
- `skills/README.md`: el comando es el camino principal; el bucle de bash,
  alternativa manual plegada. Obliga a avisar al sitio: anotado en el handoff,
  lo manda Charlie.
- `README.md`, la ayuda del CLI, la spec (estado y changelog), el índice de
  specs y el handoff (fila de `init`, hueco 1, sección nueva).

### Validación
- typecheck → PASS (lo corre `pnpm test` antes de la suite)
- lint      → no ejecutado (no hay script)
- tests     → PASS por exit code, 67/67
- audit:self → 0 / 100 con la fila ADR-018 en el árbol

### Pendiente para la siguiente sesión
- [ ] Aviso al sitio por el bloque de instalación de `skills/README.md`: su
      apéndice repite el bucle y ahora el camino principal es el comando.
- [ ] El workflow de publish (pendiente 4 del handoff), que estrena con la
      `0.2.0`: es otro feature, no entró acá.
- [ ] Los de la sesión 1 siguen en pie: las dos divergencias de
      `protocolo-cierre`, el CHANGELOG con el componente del sitio, y los
      cuatro hallazgos del detector, más el quinto que la spec anotó (el
      check 3 no ve una spec activa en `docs/specs/`).
- [ ] La entrevista de `init` (hueco 2), cuando exista el manifiesto; escribe
      dentro de las mismas marcas.

## 2026-09-18 (sesión 3) — CHG-001: `init` salta lo que existe y sigue

### Resumen
Primer cambio del repo que pasa entero por `protocolo-cambios`: `init` deja de
morir cuando `AI-FIRST.md` existe. Lo saltado se reporta y el comando sale con
0. Es el prerrequisito del `init` completo. Sesión delegada por Charlie desde
otra sesión de Claude Code, con el CHG como contrato.

### CHG-001 (`src/init.ts`, `src/cli.ts`, `test/init.test.ts`)
- `ResultadoInit` gana `saltados`; `AI-FIRST.md` existente y el ADR existente
  van ahí. El error «Ya existe AI-FIRST.md» desaparece.
- El CLI imprime `escrito <archivo>` / `saltado <archivo> (ya existe)`, y la
  ayuda deja de prometer el error.
- La prueba que fijaba el error pasa a comprobar que salta sin cambiar un byte
  y que el ADR que falta sí se escribe; una prueba nueva cubre el repo con los
  dos archivos presentes. 60 → 61 pruebas.
- Verificado a mano sobre un repo desechable: dos corridas seguidas, la segunda
  con los dos archivos saltados, salida 0 y `AI-FIRST.md` idéntico.

### Cierre del cambio
- Resumen en `docs/changes/CHANGE_LOG.md`; el CHG salió de `pending/`. Con eso
  el check 3 vuelve a omitirse, como se esperaba.
- La spec `docs/specs/init-completo.md` marca el cambio previo como hecho.
  README y el handoff dicen que `init` salta en vez de detenerse.
- Sin fila nueva de ADR: ADR-017 ya estaba escrita en `abda74c`.

### Validación
- typecheck → PASS (lo corre `pnpm test` antes de la suite)
- lint      → no ejecutado (no hay script)
- tests     → PASS por exit code, 61/61
- audit:self → 20 / 100 antes del commit (P1 en `src/cli.ts`: la fila ADR-017
  está en el commit anterior y el check compara el árbol contra HEAD). Se
  verifica con `--base v0.1.3` tras el commit, rango que incluye la fila.

### Pendiente para la siguiente sesión
- [ ] El `init` completo con `/protocolo-features`, ya sin bloqueo: la spec
      está validada y su cambio previo, hecho.
- [ ] Los de la sesión 1 siguen en pie: las dos divergencias de
      `protocolo-cierre`, el CHANGELOG con el componente del sitio, y los
      cuatro hallazgos del detector.

## 2026-09-18 (sesión 2) — Sale la 0.1.3, y las skills recién instaladas no se usaron

### Resumen
Se publicó la `0.1.3` y se documentó cómo salió. Los tres commits posteriores al
primer cierre se hicieron a mano, sin invocar ninguna de las skills instaladas
en la sesión 1. Esta entrada existe para registrarlo y para dejar la regla en
`AGENTS.md`.

### Publicación
- `prod` avanzó a `a2176c3` y la `0.1.3` salió a npm por la vía web de npm 11,
  con el 2FA de la cuenta. El tarball publicado es idéntico al construido acá
  (shasum `d14c2491…`); `npx @falcux/ai-first@0.1.3 --help` responde desde una
  carpeta vacía con salida cero.
- El `409 previously staged version` que siguió no fue un fallo: el CLI chocó
  con la versión que la autenticación web ya había publicado. La regla —mirar
  `dist-tags` antes de reintentar— quedó en `docs/HANDOFF.md`.

### Commits hechos fuera de las skills (b4702fb, 9da1985, 7c33437)
- Registro del publish en el handoff, y corrección del README, que decía
  «publicado en 0.1.0» tres versiones después.
- Un P2 llegó al commit `b4702fb`: un archivo inexistente nombrado entre
  acentos graves en el handoff. Se leyó la última línea de `audit:self` en vez
  de comprobar el resultado; corregido en `9da1985` con la compuerta puesta.
- Regla nueva en `AGENTS.md`: este repo es el primer adoptante de su paquete.
- Ninguno pasó por `protocolo-cambios`, y el tramo no se cerró con
  `protocolo-cierre` hasta esta entrada. Lo señaló Charlie.

### Validación
- typecheck → no ejecutado en este tramo (sin cambios en `src/`)
- lint      → no ejecutado (no hay script)
- tests     → no ejecutado en este tramo (sin cambios en `src/` ni `test/`)
- audit:self → 0 / 100 en cada commit, salvo `b4702fb` (8 / 100, corregido en `9da1985`)

### Pendiente para la siguiente sesión
- [ ] Los de la sesión 1 siguen en pie: el `init` completo con
      `/protocolo-features`, las dos divergencias de `protocolo-cierre`, el
      CHANGELOG con el componente del sitio, y los cuatro hallazgos del detector.
- [ ] Sin bump en este tramo: los tres commits son `docs:`.

## 2026-09-18 (sesión 1) — El repo empieza a usar su propia metodología

### Resumen
Las rutas de las skills se alinearon con el manual, la prosa del repo se mudó a
`docs/`, y cinco skills del paquete quedaron instaladas en `.agents/skills/` por
enlace. Es la primera entrada de este registro: existe porque esta sesión lo creó.

### Skills y templates — publicado en `prod` (c7170e3)
- `protocolo-cierre`, `protocolo-cambios`, `version-bump` y cinco templates: el
  registro de sesión y el de cambios pasan a `docs/`. El mismo documento se
  nombraba con y sin prefijo por toda la colección (ADR-015).
- Las 29 menciones del registro de decisiones en skills y templates pasan a
  `docs/ADR.md` (ADR-016).
- `AGENTS.md` y `AI-FIRST.md`: el ejemplo del 68 está en la portada del sitio,
  no en la landing comercial, que es otro repo.

### Estructura del repo — publicado en `prod` (c7170e3)
- `HANDOFF.md`, `ADR.md` y `SPEC-PAQUETE.md` → `docs/`, con `git mv`.
  `AI-FIRST.md` se queda en la raíz: el detector lo abre por nombre.
- `artefactos` y `superficies_de_decision` apuntan a las rutas nuevas. Nueve
  comentarios de `src/` y el mensaje del CLI para comandos mapeados, también.
- Seis rutas de otros repos en el handoff y en ADR-010 perdieron los acentos
  graves: el check 4 las cobraba como P2 desde que existe `docs/`.

### La herramienta configurada acá — sin commitear al escribir esto
- Cinco enlaces en `.agents/skills/` hacia `skills/`: `protocolo-features`,
  `protocolo-cambios`, `protocolo-cierre`, `version-bump`, `test-fix`. Cargaron
  en la misma sesión, sin reiniciar.
- `docs/changes/CHANGE_LOG.md` y `docs/changes/pending/` creados;
  `alcance.spec` declarado en `AI-FIRST.md`. El check 3 pasa de «no declarado»
  a «sin spec activa».
- `AGENTS.md`: sección «Cómo se trabaja acá» con la tabla de equivalencias, y
  una regla nueva en «What NOT to do» sobre las rutas ajenas.
- Tags locales `v0.1.0`, `v0.1.1` y `v0.1.2` sobre los commits que salieron a
  npm (975c1c4, 8fb98ed, 93c19e9).

### Coordinación con el sitio
- El sitio adoptó `docs/ADR.md` en sus cuatro menciones y verificó nuestro
  `prod`. De paso corrigió dos errores propios: un aviso que decía que el
  detector estaba sin publicar, y un conteo de 9 templates.
- Sin decidir: el archivado del registro de sesión pasadas ~50 entradas, que el
  manual define y la skill no implementa, y quitar el «sesión N» de las
  entradas. El sitio y esta sesión coinciden en hacer las dos.

### Validación
- typecheck → PASS (tsc corre dentro de `pnpm test`)
- lint      → no ejecutado (no hay script de lint)
- tests     → PASS (60/60, exit 0)
- audit:self → 0 / 100

### Pendiente para la siguiente sesión
- [ ] **El `init` completo.** Los seis pasos que esta sesión hizo a mano son su
      lista de aceptación: enlazar o copiar las skills elegidas, crear
      `docs/changes/pending/` y `docs/changes/CHANGE_LOG.md`, declarar
      `alcance.spec`, abrir `docs/SESSION_LOG.md`, añadir la sección de
      equivalencias a `AGENTS.md`, y no tocar nada que ya exista. Arrancar con
      `/protocolo-features`; es el pendiente que `docs/HANDOFF.md` tiene primero
      después del publish. **Su primera corrida real es sobre este repo**: si no
      lo configura, no está terminado (regla en `AGENTS.md`).
- [ ] Decidir las dos divergencias de `protocolo-cierre` con el manual
      (archivado y numeración) e implementarlas. Toca una skill protegida:
      aviso al sitio.
- [ ] `CHANGELOG.md` en la raíz —no confundir con `docs/changes/CHANGE_LOG.md`—
      y, en el sitio, un componente que lea la versión de npm y las notas del
      CHANGELOG. Es la petición con la que arrancó la sesión.
- [ ] Cuatro hallazgos del detector, anotados en `docs/HANDOFF.md` bajo la
      entrada del 2026-09-18.
