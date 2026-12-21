# `ai-first ramas` — limpiar, integrar y vigilar las ramas desde el cierre

> Spec de feature, con el formato de `templates/SPEC_MODULO_TEMPLATE.md`. Cubre
> un comando nuevo, una clave nueva en `AI-FIRST.md`, una pregunta de la
> entrevista y dos pasos nuevos en el cuerpo de `protocolo-cierre`. Sin modelo
> de datos, permisos, API ni interfaz. Estado: **validada por Charlie e
> implementada el 2026-12-21** (ADR-029).
> Pre-implementación de `protocolo-features` (Pasos 1, 2, 5 y 7) en este
> documento; los pasos 3, 4 y 6 no aplican a un CLI sin interfaz.

## Contexto de negocio [OBLIGATORIO]

`protocolo-cambios` abre una rama por cambio (`change/CHG-XXX-nombre`) y ahí
termina: ninguna skill la integra ni la borra. Cada CHG deja una rama viva en
local y en `origin`, y al cabo de un mes nadie sabe cuáles ya entraron.

Dos repos de Charlie lo resolvieron por su cuenta, en el cierre de sesión:

- **El sistema de diseño Currulao** (atc-platform-currulao-designsystem, en su
  protocolo-cierre y en scripts/git/limpiar-ramas.sh). Tiene dos capas: un
  barrido al inicio del cierre, que borra las ramas cuya punta ya está entera
  en `dev`, `qa` o `main`, y un último paso que, con un sí explícito, integra
  la rama de la sesión a `dev` y la borra.
- **El CRM de Compliance** (CHG-467 de ese repo, en su skill session-closure).
  Tiene solo el barrido, adaptado a sus ramas `dev-sprint-N`, `qa-deploy` y
  `prod`. La rama de la sesión sobrevive un cierre de más.

Los dos scripts nacieron iguales y en menos de dos meses ya difieren en las
ramas protegidas, en las bases y en los comentarios. Es la prueba de por qué
esto no puede ser una plantilla: `init` nunca sobreescribe (ADR-003), así que
un script escrito por `init` quedaría congelado en cada repo adoptante, sin
recibir ningún arreglo. Por eso es un **comando del paquete**, que se actualiza
con cada versión y que la suite prueba. Decidido por Charlie el 2026-12-21.

Lo tercero que pidió: cuando un lote llega a producción, `dev`, `qa` y `prod`
tienen que quedar sincronizadas. Avanzar las ramas de promoción es una decisión
humana y despliega, así que el paquete **solo reporta** el desfase y no mueve
nada. También decidido el 2026-12-21.

## Alcance [OBLIGATORIO]

**Incluye**

1. **Una clave nueva en `AI-FIRST.md`, `ramas`**, opcional:

   ```yaml
   ramas:
     # El camino del trabajo hasta producción, en orden. La primera es donde
     # se integra; todas son bases y ninguna se borra.
     promocion: [dev, qa, prod]
     # Opcional. Patrones de ramas que tampoco se borran nunca, y que también
     # cuentan como bases: una rama contenida en ellas ya entró.
     protegidas: ["dev-sprint-*", "v*"]
   ```

   Sin `ramas`, nada cambia: el comando sale con 2 y dice cómo declararla, y
   el cierre se salta sus dos pasos. El lector valida la forma como valida
   `perfil`: una lista vacía o un valor que no es cadena es error de formato.

2. **El comando `ai-first ramas`**, con tres modos:

   - **Sin banderas, reporta y no toca nada.** Lista las ramas que borraría,
     las que siguen vivas y el estado de la sincronía. Es lo que corre quien
     solo quiere mirar.
   - **`--limpiar`** borra, en local y en `origin`, las ramas de trabajo que
     ya entraron. Una rama se borra solo si cumple todo esto, como en el
     script de Currulao:
     - no está en `promocion`, no casa con `protegidas` y no es la rama por
       defecto de `origin` (`origin/HEAD`);
     - no es la rama en la que se está parado;
     - su punta está entera en alguna base (`merge-base --is-ancestor` contra
       `origin/<base>`), así que no se pierde ningún commit;
     - su punta no es la misma de esa base. Una rama recién creada y sin
       commits propios queda viva hasta que tenga trabajo y ese trabajo entre.
   - **`--integrar <rama>`** integra la rama de la sesión en la primera rama
     de `promocion` y la borra. Va en este orden, y se detiene en el primer
     paso que falle:
     1. el árbol de trabajo está limpio; si no, sale sin tocar nada;
     2. se cambia a la rama de integración y hace `pull --ff-only`;
     3. `merge --no-ff <rama>`; si choca, `merge --abort`, vuelve a `<rama>`
        y sale con 1 sin empujar nada;
     4. se empuja la rama de integración;
     5. `branch -d <rama>`, nunca `-D`: si no entró entera, git se niega;
     6. si existe en `origin`, se borra ahí.

     Termina parado en la rama de integración.

   Los tres modos hacen `fetch --prune origin` antes de decidir y aceptan
   `--json`. Sin remoto `origin`, las bases son las ramas locales y no se
   borra nada remoto.

3. **El reporte de sincronía**, en los tres modos. Por cada par consecutivo de
   `promocion`, de abajo arriba (`dev`←`qa`, `qa`←`prod`), dice si la de abajo
   contiene la punta de la de arriba. Si no la contiene: «a `qa` le faltan 2
   commits de `prod`». Lo que `dev` tiene y `qa` todavía no es lo normal entre
   lotes, y se reporta como pendiente de promover, no como desfase. No hace
   ningún merge.

4. **Una pregunta en la entrevista de `init`**: «¿Por qué ramas pasa el
   trabajo hasta producción?». Es de texto y viene con un valor por defecto
   deducido de las ramas de `origin` que ya existen localmente (sin `fetch`):
   `dev`/`develop` primero, `qa`/`staging` en medio y
   `prod`/`main`/`master` al final. «ninguna» deja el contrato sin `ramas`.
   La respuesta va a `ramas.promocion` del `AI-FIRST.md` que se escribe.
   `protegidas` no se pregunta: se escribe a mano.

5. **Sin entrevista, o con un `AI-FIRST.md` que ya existe**, `init` no escribe
   `ramas` (ADR-003). Si detecta ramas y el contrato no las declara, lo
   reporta como sugerido, con el bloque listo para pegar, igual que con las
   respuestas guardadas (ADR-026).

6. **Dos pasos nuevos en el cuerpo de `protocolo-cierre`**, que solo aplican si
   `AI-FIRST.md` declara `ramas`:
   - **Paso 0, «Limpiar las ramas que ya entraron»:** `ai-first ramas
     --limpiar`, antes del Paso 1. Lo que imprime va al reporte.
   - **Fase D, «Integrar»**, después del commit de la Fase C. Si la sesión
     trabajó en una rama, la AI pregunta «¿Ya se puede integrar `<rama>` a
     `<primera de promocion>` y borrarla?», y solo con un sí explícito corre
     `ai-first ramas --integrar <rama>`. Con un no, la rama queda viva y el
     barrido del siguiente cierre la recoge cuando entre. Un conflicto no lo
     resuelve la AI: avisa.
   - **El Paso 7 gana dos líneas:** `✓ Ramas: borradas [lista] | sin ramas
     para limpiar` y `✓ Sincronía: dev, qa y prod alineadas | a qa le faltan N
     commits de prod`. La de la integración, `✓ Integrada: <rama> → dev,
     borrada | <rama> sigue viva`, va en la tabla de la Fase D, que corre
     después del reporte.
   - **La tabla de fases** del Propósito pasa de tres a cuatro: la Fase D la
     hace la AI con el sí del humano.

7. **Este repo lo usa primero.** `AI-FIRST.md` declara `ramas: { promocion:
   [dev, prod] }` a mano, porque el archivo ya existe e `init` no lo toca, y
   `ai-first ramas` corre acá.

**No incluye**

- **Sincronizar las ramas de promoción.** El comando no hace merge ni push en
  `qa` ni en `prod`. Avanzar `prod` lo decide Charlie (AGENTS.md, «Ramas»).
- **Tocar `protocolo-cambios`.** Su línea «Branch por cambio» podría decir que
  la rama sale de la primera de `promocion`. Es otra skill que asume «Gobierno
  del contexto»: va en otro cambio, si hace falta.
- **Reconocer merges por squash.** Una rama que entró a `qa` por un PR con
  squash no es ancestro de ninguna base y queda viva. Falla del lado seguro:
  no borra lo que no puede probar que entró. Se documenta en la ayuda.
- **Que el detector mire ramas.** `audit` no cambia.
- **Reemplazar los scripts de Currulao y Compliance.** Cada repo decide cuándo
  pasa al comando.

## Dependencias [OBLIGATORIO]

- `src/ai-first-md.ts`: leer y validar `ramas`. Es superficie de decisión.
- `src/git.ts`: las preguntas nuevas a git —ramas locales y remotas, ancestro,
  rama actual, rama por defecto de `origin`, cuántos commits faltan— y las
  acciones: `fetch --prune`, `switch`, `pull --ff-only`, `merge --no-ff`,
  `merge --abort`, `branch -d`, `push` y `push --delete`. Todo con
  `execFileSync` y argumentos separados, como lo que ya está ahí.
- `src/glob.ts`: los patrones de `protegidas`.
- `src/entrevista.ts` y `src/init.ts`: la pregunta, la detección y la
  sugerencia.
- `src/cli.ts`: el comando y su ayuda. Es superficie de decisión.
- `skills/protocolo-cierre/SKILL.md`: el cuerpo. **Obliga a avisar al sitio**
  para revisar su capítulo «Gobierno del contexto».
- No entra ninguna dependencia.
- No toca: `audit`, las verificaciones, el puntaje, `protocolo-cambios` ni
  `version-bump`.

**La regla de red.** AGENTS.md prohíbe una llamada de red en el detector y en
`init`. Este comando es otro, y su red es la de git contra el remoto del propio
repo, como cualquier `git push`: no hay API, ni modelo, ni servidor del paquete.
`init` sigue sin red: la detección de la pregunta 4 lee las referencias que ya
están en el repo, sin `fetch`. Va escrito en el ADR.

## Reglas de negocio [OBLIGATORIO]

1. **Nunca se borra un commit.** Una rama se borra solo si su punta está en una
   base de `origin`. Lo que no se puede probar, se deja.
2. **Nunca se mueve una rama de promoción** salvo la primera, y solo en
   `--integrar`. `qa` y `prod` no las toca el comando.
3. **Sin banderas, el comando no cambia nada.** Mirar es gratis; borrar y
   integrar se piden con su bandera.
4. **Un conflicto no se resuelve.** `--integrar` aborta el merge, vuelve a la
   rama y sale con 1.
5. **La sincronía es un reporte.** Un desfase no cambia el código de salida.
6. **Códigos de salida:** 0 si hizo lo que se pidió; 1 si `--integrar` no pudo
   (árbol sucio, conflicto, push rechazado); 2 si es un error de uso (sin
   `AI-FIRST.md`, sin `ramas`, la rama a integrar no existe).
7. **Lo que no se sabe no se inventa.** Sin ramas detectadas, la pregunta de la
   entrevista viene con el valor por defecto vacío.

## Archivos del módulo [OBLIGATORIO]

- `src/ramas.ts`: nuevo. Decide qué se borra, integra y calcula la sincronía.
  No imprime.
- `src/git.ts`: las preguntas y acciones de arriba.
- `src/ai-first-md.ts`: `ramas` en `AiFirst` y en `interpretar`.
- `src/cli.ts`: el comando `ramas`, su ayuda y su salida.
- `src/entrevista.ts`: la pregunta.
- `src/init.ts`: la detección en `escanear`, `ramas` en `generarAiFirst` y la
  sugerencia.
- `test/ramas.test.ts`: nuevo, sobre repos desechables con un remoto `--bare`
  local. Sin mocks y sin red.
- `test/ai-first-md.test.ts`, `test/entrevista.test.ts`, `test/init.test.ts`.
- `skills/protocolo-cierre/SKILL.md`: el Paso 0, la Fase D y el reporte.
- `docs/SPEC-PAQUETE.md`: `ramas` en §5.
- `AI-FIRST.md`: `ramas` de este repo.
- `docs/ADR.md`: la fila de la decisión.
- `README.md`, `AGENTS.md`: el comando nuevo (pasan de tres comandos a cuatro).
- `CHANGELOG.md`: la entrada de la versión.

## Criterios de aceptación [OBLIGATORIO]

Sobre un repo desechable con un remoto `--bare`, ramas `dev`, `qa` y `prod`, y
`ramas.promocion: [dev, qa, prod]`:

1. Una rama `change/CHG-001` integrada en `dev`: `ai-first ramas` la lista y no
   la borra; `--limpiar` la borra en local y en `origin`.
2. No se borran: una rama con commits fuera de toda base, la rama actual, una
   rama recién creada en la punta de `dev`, `dev`, `qa`, `prod`, una rama que
   casa con `protegidas` ni la rama por defecto de `origin`.
3. Una rama contenida solo en una rama de `protegidas` se borra.
4. Una rama integrada por squash queda viva.
5. Con un commit en `prod` que `qa` no tiene, el reporte dice cuántos faltan y
   dónde. Con las tres alineadas, dice «alineadas». Ninguno cambia el código de
   salida.
6. `--integrar change/CHG-002` con el árbol limpio: queda en `dev` como merge
   sin fast-forward, `dev` empujada, la rama borrada en local y en `origin`, y
   el repo parado en `dev`.
7. `--integrar` con conflicto: sale con 1, sin merge a medias, parado en la
   rama y sin nada empujado. Con el árbol sucio: sale con 1 sin tocar nada.
8. Sin `ramas` en `AI-FIRST.md`, o sin `AI-FIRST.md`: sale con 2 y dice cómo
   declararla.
9. `init` con entrevista en un repo con `origin/develop`, `origin/qa` y
   `origin/main`: el valor por defecto es «develop, qa, main» y la respuesta
   queda en `ramas.promocion`. «ninguna» no escribe la clave.
10. `init` sobre un `AI-FIRST.md` que ya existe y no declara `ramas`: no lo
    escribe y reporta la sugerencia.
11. `protocolo-cierre` trae el Paso 0, la Fase D y las dos líneas del reporte,
    condicionados a `ramas`.
12. Este repo declara `ramas` y `ai-first ramas` corre acá.
13. `pnpm test` en verde por su exit code, `audit:self` en 0 / 100.

## Secuencia de implementación (Paso 7)

Variante **contrato-cli**, la de este repo, en secuencial y sin agentes:

| # | Paso | Qué | Verifica |
|---|---|---|---|
| 1 | Contrato | `ramas` en `ai-first-md.ts` y en §5 de la spec del paquete; fila del ADR | `pnpm test` (lector) |
| 2 | Dominio | `git.ts` y `ramas.ts`: limpiar, integrar y sincronía | `pnpm test` (criterios 1-8) |
| 3 | Interfaz | `ai-first ramas` en `cli.ts`, con ayuda y `--json` | `pnpm test` (CLI) |
| 4 | `init` | detección, pregunta y sugerencia | `pnpm test` (criterios 9-10) |
| 5 | Skill | cuerpo de `protocolo-cierre` | lectura contra el criterio 11 |
| 6 | Adopción | `ramas` en el `AI-FIRST.md` de este repo, README, AGENTS, CHANGELOG | `ai-first ramas` aquí, `audit:self` |
| 7 | Cierre | `test-fix`, `protocolo-cierre`, `version-bump` (MINOR) y aviso al sitio | criterio 13 |

Se omiten: migración, compartido e interfaz gráfica, porque no hay base de
datos ni UI.

## Inventario de reuso (Paso 2)

| Pieza | Decisión | Justificación |
|---|---|---|
| Leer `ramas` del contrato | Extiende `src/ai-first-md.ts` | Es el único sitio que interpreta el frontmatter |
| Preguntas y acciones de git | Extiende `src/git.ts` | Lo único que se le pregunta a git; ya tiene `execFileSync` sin shell |
| Patrones de `protegidas` | Reusa `src/glob.ts` | Los mismos globs de `superficies_de_decision` |
| La pregunta | Extiende `src/entrevista.ts` | Las preguntas son datos; la suite las recorre sin TTY |
| Escribir y sugerir `ramas` | Extiende `generarAiFirst` y el patrón de sugerencias de `init.ts` | Es como entraron `perfil` y `adaptacion` (ADR-026) |
| Reglas de borrado | Porta `limpiar-ramas.sh` de Currulao a `src/ramas.ts` | Las reglas están probadas en dos repos reales; el script no se copia porque se congelaría |
| Integrar a la primera de `promocion` | Nueva, en `src/ramas.ts` | Hoy son cinco comandos en la prosa de la skill de Currulao; en el paquete se prueban |
| Sincronía | Nueva, en `src/ramas.ts` | Nadie la calcula hoy; usa las mismas preguntas de ancestro |
| Salida en texto y `--json` | Sigue el patrón de `audit` en `cli.ts` | Los mismos códigos de salida y la misma bandera |

`src/ramas.ts` es el único módulo nuevo. Lo usa solo el CLI, y la skill lo usa
a través del comando. Va aparte para que la suite lo pruebe sin pasar por la
terminal, como `audit.ts`.

## Estado de implementación [CRECE]

### Implementado
- Los trece criterios (2026-12-21). Veinte pruebas nuevas: trece de
  `test/ramas.test.ts` sobre repos con un remoto `--bare`, dos del lector, una
  del glob, una de la entrevista y tres de `init`. Suite en 177.
- Este repo declara `ramas: { promocion: [dev, prod] }`. La primera corrida
  reportó «dev tiene 2 commits por promover a prod», que es lo que dice
  `git log origin/prod..origin/dev`.

### Pendiente
- Avisar al sitio: el cuerpo de `protocolo-cierre` cambió y el comando es nuevo.

## Notas de implementación [CRECE]

- **`protegidas` no usa `coincide`.** Sin «/», `coincide` compara contra el
  último segmento, como un nombre de archivo, y `v*` habría protegido también
  `feature/v2`. Se agregó `coincideNombre` a `src/glob.ts`, que compara el nombre
  entero con las mismas reglas de `*` y `**`.
- **Sin entrevista, `ramas` queda comentada** en un `AI-FIRST.md` nuevo, con las
  ramas detectadas o con `dev, qa, prod` de ejemplo, como
  `superficies_de_decision` cuando no encuentra ninguna. El borrador decía
  «se sugiere», pero sugerir pegar algo en el archivo que la misma corrida
  acaba de escribir sobraba.
- **La pregunta va al final de la entrevista**, después de las zonas: es la
  única que no adapta ninguna skill, y así las respuestas de antes no cambian de
  sitio.
- **Las bases salen de `origin`, no de las ramas locales**: lo que sólo está en
  un `dev` local todavía no entró para nadie más. Sin remoto, son las locales.
- **La línea de sincronía concuerda en número** (0.9.1): con un commit de
  desfase decía «le faltan 1 commit… tráelos». Lo encontró la sesión del sitio
  al reproducir un hotfix suelto en `prod`, que es el caso más común.
- **`--integrar` avanza la rama de integración** hasta `origin/<rama>` con
  `merge --ff-only` en vez de `pull`: el `fetch` ya se hizo, y así no depende de
  que la rama local tenga upstream configurado.

## Preguntas abiertas [OPCIONAL]

1. ¿Script en `plantillas/` o comando? — **Respuesta (2026-12-21):** comando.
2. ¿Los pasos del cierre en el bloque de adaptación o en el cuerpo? —
   **Respuesta (2026-12-21):** en el cuerpo de `protocolo-cierre`. Se avisa al
   sitio.
3. ¿Sincronizar o reportar? — **Respuesta (2026-12-21):** reportar.
4. ¿La integración la hace el comando (`--integrar`) o queda como cinco
   comandos de git en la prosa de la skill, como en Currulao? — Recomendación:
   el comando, por la misma razón que la limpieza. — **Respuesta
   (2026-12-21):** el comando.
5. ¿El modo sin banderas solo reporta, o borra por defecto como el script de
   Currulao? — Recomendación: solo reporta (regla 3). — **Respuesta
   (2026-12-21):** solo reporta.

## Changelog de esta spec

- 2026-12-21 — Borrador inicial, Paso 1 de `protocolo-features`, a partir de
  los cierres de Currulao y Compliance y de las tres decisiones de Charlie.
- 2026-12-21 — Validada por Charlie con las dos recomendaciones: `--integrar`
  es del comando y el modo sin banderas solo reporta.
