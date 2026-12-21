# Registro de versiones — `@falcux/ai-first`

Qué cambió en cada versión publicada, para quien instala el paquete. El porqué
de cada decisión está en `docs/ADR.md`, y la cronología de cómo se trabajó, en
`docs/SESSION_LOG.md`.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
el versionado es [SemVer](https://semver.org/lang/es/).

**Cada entrada se fecha en el mismo commit que sube el número del manifiesto**,
que es el último momento en que el texto alcanza a viajar en el tarball. Si el
publish se retrasa a otro día, la fecha se corrige al publicar. Una versión
etiquetada que nunca llegó al registro se marca «sin publicar».

## [0.9.2] — 2026-12-21

### Cambiado

- **El flujo de integración continua corre sólo en las puertas.** Si
  `AI-FIRST.md` declara `ramas` (o las responde la entrevista), `init` escribe
  `ai-first.yml` con `branches` en las ramas que siguen a la de integración,
  por ejemplo `[qa, prod]`. Salta el PR entre dos ramas de promoción, que trae
  el commit ya auditado, y con Changesets el PR de versiones. Sin ramas, corre
  en todo PR, como antes. En los dos casos, un push nuevo a un PR cancela la
  corrida anterior. Un `ai-first.yml` que ya existe no se toca: si corre en
  todo PR, `init` sugiere el filtro.

## [0.9.1] — 2026-12-21

### Corregido

- **`ai-first ramas` concuerda en número al reportar un desfase.** Con un solo
  commit decía «a qa le faltan 1 commit de prod: tráelos…»; ahora dice «le falta
  1 commit… tráelo». Es el caso más común: un hotfix suelto en `prod`.

## [0.9.0] — 2026-12-21

### Agregado

- **`ai-first ramas`, el cuarto comando.** Lee la clave nueva `ramas` de
  `AI-FIRST.md`: `promocion`, el camino del trabajo hasta producción en orden
  (por ejemplo `[dev, qa, prod]`), y `protegidas`, patrones de ramas que nunca
  se borran. Sin banderas sólo reporta qué ramas de trabajo ya entraron y si las
  de promoción están sincronizadas. `--limpiar` borra, en local y en `origin`,
  las ramas cuya punta ya está en una de ellas: no se pierde ningún commit.
  `--integrar <rama>` la integra con `merge --no-ff` en la primera de
  `promocion`, la empuja y la borra; con un conflicto aborta sin empujar nada.
  La sincronía se reporta y nunca se corrige. Una rama que entró por un PR con
  squash no se reconoce como integrada y queda viva.
- **`protocolo-cierre` limpia e integra las ramas** cuando el repo declara
  `ramas`. El Paso 0 nuevo borra las que ya entraron, y la Fase D nueva, después
  del commit y con un sí explícito, integra la rama de la sesión. Sin `ramas`,
  la skill hace lo mismo que antes.
- **La entrevista de `init` pregunta las ramas de promoción**, con las de
  `origin` que el repo ya conoce como respuesta por defecto. Sin entrevista
  quedan comentadas en el `AI-FIRST.md` nuevo; sobre uno que ya existe, se
  sugieren.

Incluye entera la `0.8.2`, que no llegó a publicarse.

## [0.8.2] — 2026-12-18 — sin publicar

> Subida en el manifiesto y nunca publicada: la `0.9.0` salió antes y la
> incluye entera.

### Corregido

- **En la pregunta de skills de la entrevista, escribir números marca o
  desmarca esas casillas sin tocar las demás.** Antes, la selección entera se
  reemplazaba: quien escribía «1,2» para sumar dos skills perdía todas las que
  venían marcadas. Ahora, después de cada respuesta la lista se vuelve a mostrar
  con lo que quedó, y Enter la confirma. Si escribías la lista completa de lo que
  querías, ahora cada número alterna su casilla. `--skills` no cambia: sigue
  siendo la lista exacta.
- **La entrevista ofrece un solo versionador.** `changeset-review` aparece sólo
  si el repo versiona con Changesets, y `version-bump` sólo si no.

## [0.8.1] — 2026-10-15

### Corregido

- **En un repo con Changesets, `protocolo-cierre` recibe su adaptación aunque
  `init` corra sin entrevista**, por ejemplo cuando lo corre un agente sin
  terminal. En la 0.8.0 quedaba sin ella, y su Paso 6 mandaba a `version-bump`,
  que en ese repo no se instala. Ahora dice que el número lo sube `changeset
  version` y que se corra `changeset-review`. Lo que no sabe sin entrevista,
  como el comando de pruebas, lo deja dicho de forma genérica, sin inventarlo.
  Si ya instalaste con la 0.8.0, `init --entrevista` lo arregla.

## [0.8.0] — 2026-10-15

### Añadido

- **`changeset-review`, la duodécima skill**, para repos que versionan con
  Changesets. Revisa cada changeset pendiente contra el diff de su paquete:
  si su tipo (major, minor, patch o vacío) corresponde a lo que cambió, si una
  major trae su guía de migración y si el lote ya amerita mergear el PR de
  versiones. Sólo reporta: no edita changesets ni mergea.
- **`init` detecta Changesets** por `.changeset/config.json`. Con ese archivo,
  instala `changeset-review` en lugar de `version-bump` y no pregunta por el
  manifiesto. La adapta sin preguntar nada, con lo que encuentra en el repo:
  los paquetes, la rama base, la forma de los tags y el título del PR de
  versiones. En esos repos, el Paso 6 de `protocolo-cierre` pide comprobar el
  changeset de la sesión en vez de subir un número. `--skills` sigue mandando.

### Cambiado

- **El aviso al inicio del bloque de adaptación** dice ahora que lo escribió
  `init` con lo que respondió la entrevista y con lo que encontró en el repo.
  Cambia dentro de las marcas en la siguiente corrida con entrevista.

## [0.7.0] — 2026-10-15

### Añadido

- **Una skill que agregas después sale adaptada.** `init --skills i18n` en un
  repo ya configurado instala sólo la que falta y la adapta con lo que
  respondiste en la entrevista, sin volver a preguntar. Para eso, la entrevista
  guarda ahora sus respuestas en un mapa `adaptacion` del frontmatter de
  `AI-FIRST.md`. Las skills que ya tenías no se tocan. Si tu `AI-FIRST.md` no
  tiene `perfil`, el reporte lo dice; `init --entrevista` lo resuelve, y si el
  archivo ya existía te sugiere qué pegar en él.
- **`ai-first skill <nombres>` instala skills sueltas, sin la metodología.**
  Escribe sólo `.agents/skills/<nombre>` y el enlace `.claude/skills`: ni
  `AI-FIRST.md`, ni `docs/`, ni `AGENTS.md`, ni el punto de control, y no
  necesita git. Con terminal pregunta sólo lo que esas skills necesitan para
  adaptarse, y no lo guarda; sin terminal las deja sin adaptar y lo dice.
- **`init` avisa cuando un proyecto sin documentación se queda sin
  `protocolo-arranque`**, la skill que define el producto: PRD, arquitectura y
  specs. Antes sólo se instalaba con la entrevista y, por cualquier otro camino,
  quedaba fuera sin aviso. Esos caminos son: sin terminal (por ejemplo, cuando
  lo corre un agente), con `--sin-entrevista`, con `--skills` sin ella o
  desmarcada en la entrevista. Ahora el reporte la marca como `sugerido`, con
  el comando para instalarla, y cierra con una línea que remite a ella. No se
  instala sola: lo que `init` reparte por defecto no cambia.

## [0.6.1] — 2026-10-07

### Cambiado

- **El flujo de CI que escribe `init` corre en `ubuntu-24.04`**, no en
  `ubuntu-latest`, que pasa a Ubuntu 26 desde el 2026-10-19. Así la imagen no
  cambia sin que nadie la toque. Si ya tienes el flujo escrito, `init` no lo
  reemplaza: cambia la línea `runs-on` a mano si quieres lo mismo.

## [0.6.0] — 2026-10-05

### Añadido

- **La entrevista de `init` te deja elegir qué se instala.** Muestra las skills
  opcionales con las que sugiere tu clase de producto ya marcadas: Enter las
  deja, y una lista de números las cambia. `protocolo-features`,
  `protocolo-cambios` y `protocolo-cierre` van siempre, porque la metodología
  se apoya en ellas. Después pregunta si quieres el hook de git y el flujo de
  CI. Con Enter en todo se instala lo mismo que antes, y lo que ya decidiste
  con `--skills`, `--sin-hook`, `--hook-local` o `--sin-ci` no se pregunta. Sin
  entrevista nada cambia.

## [0.5.4] — 2026-09-29

### Corregido

- **La entrevista de `init` ya no escribe dentro de una skill que es copia de un
  workspace.** En un workspace que agrupa varios repos, el workspace reparte las
  skills a cada repo como copias de solo lectura, con una cabecera
  «COPIA DE SOLO LECTURA». Si después se corría `init` con entrevista en ese
  repo, la adaptación se escribía dentro de la copia: el workspace la daba por
  editada y su siguiente sincronización la borraba sin avisar. Ahora `init` la
  reporta como sugerida y la deja como está, igual que a una skill enlazada. La
  adaptación se hace en el original, en el workspace.

## [0.5.3] — 2026-09-29

### Cambiado

- **El flujo de integración continua que escribe `init` usa las acciones que
  corren sobre Node 24**: `actions/checkout@v7` y `actions/setup-node@v7`, en
  lugar de las `@v4`, que corren sobre Node 20. GitHub avisa en cada corrida que
  Node 20 está obsoleto. El flujo también desactiva el caché automático de
  `setup-node`, que no le sirve porque no instala dependencias. Un repo que ya
  corrió `init` conserva su flujo, porque `init` nunca sobreescribe: para
  recibir el nuevo, se borra el archivo y se vuelve a correr `init`, o se
  cambian las dos líneas a mano.

## [0.5.2] — 2026-09-23

### Corregido

- **Un archivo sin extensión ya se puede declarar en el alcance de un cambio.**
  El check 3 exigía que toda ruta declarada llevara «/» o una extensión conocida,
  así que el `.npmrc`, el `.gitignore`, un `LICENSE` o un `Makefile` **no se
  podían declarar**: git sí los ve como tocados, y el P1 resultante no había
  forma de apagarlo haciendo lo correcto. Ahora se aceptan.
- **El molde del documento de cambio lo dice.** Su sección «Cómo lo lee el
  detector» era el único sitio que enumera qué cuenta como ruta, y enumeraba de
  menos.
- **El hook de `pre-push` ya no frena un push cuando el detector no pudo
  correr.** Un error de uso —no hay `AI-FIRST.md`, su formato es desconocido, la
  base del rango no existe— sale con 2, y el hook lo propagaba: frenaba igual que
  un P0, aunque su propio comentario dice que sólo un P0 interrumpe. Ahora avisa
  en dos líneas y deja pasar, como ya hacía cuando no encuentra `node` o el
  paquete. El flujo de CI sigue cortando con 2. Un hook ya instalado no cambia:
  `init` nunca sobreescribe; para el nuevo, bórralo y vuelve a correr `init`.
- **Una opción mal escrita responde en una línea.** `audit --nada`, `audit
  --base` sin valor o `audit --estricto=si` imprimían la traza de Node, en
  inglés. Ahora nombran la opción y remiten a `ai-first --help`. El código de
  salida sigue siendo 2.
- **La ayuda dice cómo se empieza.** Sin subcomando, `ai-first` imprimía la ayuda
  sin decir cuál es el primer paso. Ahora abre con
  `npx @falcux/ai-first@latest init`: sin `@latest`, `npx` puede reutilizar una
  versión vieja que tenga guardada de una prueba anterior.

### Notas

- **Salió desde `cc776eb`, no desde el commit que subió el número.** Entre los
  dos entraron el hook, la opción mal escrita y la ayuda, y viajan en esta
  versión. El `CHANGELOG.md` del tarball publicado todavía los lista como «Sin
  publicar»: el registro no deja reemplazarlo, así que el texto correcto es éste.
- **El check 4 no cambió.** Sigue exigiendo barra o extensión para señalar un
  artefacto que no existe, y hay una prueba que lo fija. Los dos checks leen las
  mismas referencias con reglas distintas a propósito: en el 3 una ruta declarada
  **excusa** un archivo tocado —y tiene que coincidir exacto con él—, y en el 4
  una ruta que no existe **acusa** con un P2. Un filtro puede ser laxo donde
  excusa y tiene que ser estricto donde acusa.

## [0.5.1] — 2026-09-22

### Corregido

- **El hook de `pre-push` ya no frena un push cuando no encuentra `node`.** Un
  push lanzado desde un cliente gráfico, un IDE o un servicio del sistema no
  hereda el PATH del shell, donde viven nvm, Homebrew y fnm; el hook moría con
  `node: command not found` y git abortaba el push. Ahora recupera `node` de las
  rutas habituales y de `nvm.sh`, y si aun así no aparece **avisa en una línea y
  deja pasar**, que es lo que la spec pedía desde el principio. La guarda
  anterior comprobaba que el archivo del detector existiera, no que hubiera con
  qué ejecutarlo.

## [0.5.0] — 2026-09-22 — sin publicar

> Etiquetada y nunca subida al registro: el defecto del hook apareció en el
> primer push real, antes de publicarla. La `0.5.1` la incluye entera.

### Agregado

- **El punto de control: el detector ya no depende de que alguien se acuerde.**
  `ai-first init` escribe dos cosas nuevas:
  - `.githooks/pre-push`, que corre `audit --base` sobre el rango que se va a
    publicar y **sin `--estricto`**: imprime los hallazgos y sólo un P0
    interrumpe el push. Se salta con `git push --no-verify`.
  - `.github/workflows/ai-first.yml`, que lo corre **con `--estricto`** en cada
    pull request, que es donde el corte por P1 y P2 sí se quiere.
  `init` apunta `core.hooksPath` a `.githooks/` sólo si estaba sin configurar:
  un `core.hooksPath` de husky o lefthook no se pisa, se reporta. Con esto el
  paquete entrega las tres capas de la metodología y el mapa de cinco huecos
  queda cerrado.
- **Tres banderas para `init`:** `--hook-local` escribe el hook en `.git/hooks/`
  y no toca la configuración del repo; `--sin-hook` y `--sin-ci` saltan lo suyo.
- **La carpeta `plantillas/`** viaja en el paquete, con el hook y el flujo como
  archivos legibles y no como cadenas incrustadas en el código.

### Notas

- **El hook no habla con la red ni exige instalación global.** Busca el
  `ai-first` del proyecto, luego el del PATH, y sólo usa `npx --no-install`, que
  no descarga. Si no encuentra ninguno, avisa en una línea y **deja pasar el
  push**: un hook que bloquea por no encontrarse a sí mismo se desinstala.
- **Por qué `pre-push` y no un hook del agente.** Los hooks quedaron fuera del
  estándar Agent Skills y cada herramienta trae su formato, así que entregarlos
  serían cuatro adaptadores propietarios. Y un evento por cada escritura corre
  sin commit, donde la anotación `ai-first: sin-decision` todavía no se puede
  leer: cobraría P1 sin dejar forma de silenciarlo. El hook de agente llegará
  como adaptador opcional sobre el evento de cierre.

## [0.4.0] — 2026-09-21

### Agregado

- **La entrevista de `init`.** Pregunta lo que no se puede deducir —fase, perfil
  del producto, comandos de verificación, secuencia de implementación, agentes
  en paralelo, manifiesto de versión— y escribe las respuestas en `AI-FIRST.md`
  y dentro de la sección «Adaptación a tu proyecto» de cada skill instalada,
  entre las marcas `<!-- ai-first:inicio -->` y `<!-- ai-first:fin -->`. Fuera
  de las marcas no toca una letra. Cierra el hueco 2 del mapa.
- **`protocolo-arranque`**, la undécima skill: conduce la definición de un
  proyecto desde una idea o un requerimiento en bruto hasta el PRD, la
  arquitectura y las specs, usando los templates del paquete. Es lo que hasta
  ahora se hacía fuera, en un proyecto de chat aparte.
- **El perfil del proyecto** en el frontmatter de `AI-FIRST.md`, con dos ejes:
  `producto` —saas, landing, api, cli, movil— y `repositorio` —unico, monorepo,
  multiple—. Decide qué skills se instalan y qué artefactos pide el arranque.
  Es opcional: un archivo sin perfil se comporta como siempre.
- `--entrevista` fuerza la entrevista aunque el proyecto ya esté documentado, y
  `--sin-entrevista` no pregunta nunca.
- Este archivo.

### Cambiado

- **`init` sobre una carpeta que no es repositorio la inicializa** y sigue, en
  vez de salir con 2. Una carpeta que no existe sigue siendo error de uso.
- **La instalación por defecto depende del perfil** cuando se entrevista: un
  producto con interfaz recibe también las skills de UX; uno sin interfaz sigue
  recibiendo las cinco de siempre. `--skills` sigue mandando sobre todo.
- Un proyecto que ya trae documentación no se entrevista salvo que se pida: se
  dice qué se encontró y por defecto se salta.

### Corregido

- **El nombre de la metodología es «Falcux AI-First»** en todo el paquete. Cinco
  skills, el README de skills y el del paquete seguían diciendo «Blueprint
  AI-First», que es el nombre que el proyecto abandonó antes de su primer
  publish. Ninguna ruta se movió.

### Notas

- **Sin terminal interactiva no hay entrevista.** En CI, con la entrada
  redirigida o dentro de otro comando, `init` se comporta como
  `--sin-entrevista` y lo dice en el reporte.
- **Una skill instalada con `--enlazar` nunca se adapta.** Escribir ahí
  cambiaría la carpeta del paquete en vez de tu copia; se reporta como sugerida.
- El paquete sigue corriendo sin modelo, sin llave de API y sin red. La
  definición del producto la conduce la skill, que ejecuta tu propio agente.

## [0.3.0] — 2026-09-21

### Agregado

- `ai-first --version` y `-v` imprimen la versión instalada del paquete. Ganan a
  cualquier comando y salen con 0. Antes, `--version` moría con
  `ERR_PARSE_ARGS_UNKNOWN_OPTION`.

## [0.2.1] — 2026-09-21

### Corregido

- El README publicado mostraba un número de versión escrito a mano, que quedaba
  viejo en cuanto salía la siguiente. Ahora lleva un badge de npm y la tabla de
  qué hay va por estado, no por versión.

## [0.2.0] — 2026-09-18

### Agregado

- **`init` completo.** Además de `AI-FIRST.md` y el registro de decisiones,
  instala las skills en `.agents/skills/`, crea el enlace `.claude/skills`, crea
  `docs/SESSION_LOG.md`, `docs/changes/CHANGE_LOG.md` y `docs/changes/pending/`,
  y mantiene un bloque delimitado en `AGENTS.md` con dónde escribe cada skill.
- `--enlazar` instala las skills como enlaces simbólicos relativos en vez de
  copiarlas, para quien las vendoriza en un monorepo.
- `--skills <lista>|todas` elige cuáles instalar. Por defecto, las cinco sin
  interfaz.
- El `AI-FIRST.md` que escribe declara `alcance.spec` apuntando a la carpeta de
  cambios que acaba de crear.

## [0.1.4] — sin publicar

Versión etiquetada que no llegó a npm: la `0.2.0` salió el mismo día y la
incluye entera.

### Cambiado

- `init` salta lo que ya existe y sigue, en vez de detenerse cuando
  `AI-FIRST.md` estaba presente. Cada ítem se reporta como escrito o saltado.

## [0.1.3] — 2026-09-18

### Cambiado

- El molde del documento de cambio pasó de `templates/` a la carpeta de la skill
  que lo usa. El paquete pasa de nueve a ocho templates.

## [0.1.2] — 2026-09-18

### Corregido

- La instalación que enseñaba el README pisaba en silencio el `SKILL.md` de un
  proyecto que ya tuviera una skill con el mismo nombre, dejaba las referencias
  del paquete mezcladas con las suyas y anidaba de más el enlace de la carpeta
  de Claude Code. Ahora se copia carpeta por carpeta, se salta entera la que ya
  existe y se dice cuál se saltó.

## [0.1.1] — 2026-09-18

### Quitado

- Los cuatro templates de protocolo, que repetían lo que las skills ya dicen.

## [0.1.0] — 2026-09-18

Primera versión pública.

### Agregado

- `ai-first audit`: las cinco verificaciones de la spec, el puntaje de entropía
  y los códigos de salida. Dos modos: árbol de trabajo para el hook local, y
  `--base <ref>` para CI. Corre en código puro: git, sistema de archivos y
  expresiones regulares, sin modelo y sin red.
- `ai-first init` mínimo: escanea el repo y escribe `AI-FIRST.md` y el registro
  de decisiones. Nunca sobreescribe.
- Las diez skills y los templates de la metodología.
