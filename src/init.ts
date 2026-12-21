// `init`: configura un repo para la metodología en un comando. Escanea, escribe
// AI-FIRST.md y el ADR, instala las skills en `.agents/skills/`, crea la
// estructura de `docs/` que los protocolos asumen y mantiene un bloque
// delimitado en AGENTS.md. Es el `init` completo de docs/specs/init-completo.md,
// montado encima del mínimo de ADR-003 (ADR-018).
//
// Desde la 0.4.0 también entrevista y adapta cada skill instalada (ADR-019), y
// desde la 0.5.0 escribe el punto de control —el hook de git y el flujo de
// integración continua— de docs/specs/punto-de-control.md. Lo que no hace es
// actualizar lo que ya estaba: crea lo que falta y reporta lo demás. Las marcas
// hacen de manifiesto donde hace falta —dentro escribe la herramienta; fuera,
// nadie— y por eso no hizo falta el `.ai-first/manifest.json` de ADR-003.
//
// Desde la 0.7.0 guarda las respuestas en AI-FIRST.md y adapta con ellas lo
// que instala una corrida sin entrevista, y `instalarSkillsSueltas` —el comando
// `ai-first skill`— instala skills sin la metodología (ADR-026, ADR-027).
//
// Regla de oro: nunca sobreescribe. Ni archivos, ni carpetas, ni enlaces. Lo
// que ya existe se salta y se reporta como tal; saltar no es error (ADR-017).
// Una skill que existe se salta ENTERA, no se fusiona (ADR-014). Correrlo dos
// veces deja el repo igual.

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOMBRE_ARCHIVO, interpretar, ErrorAiFirst, type AiFirst, type Perfil } from './ai-first-md.js';
import { parse as parseYaml } from 'yaml';
import { esRepoGit, fijarHooksPath, hooksPathConfigurado, inicializarRepo, listarArchivos, ramasRemotasConocidas, ultimoTag } from './git.js';
import { coincide } from './glob.js';
import { bloqueDeSkill, clavesQueLeen, CLAVES_GUARDADAS, ENCABEZADO_ADAPTACION, seDeduceDelRepo, skillsAdaptables } from './adaptacion.js';
import { conVersionador, perfilDe, ramasDeRespuesta, skillsDelPerfil, SKILL_ARRANQUE, SKILLS_FIJAS, type AlcanceEntrevista, type Respuestas } from './entrevista.js';

export interface Sugerencia {
  ruta: string;
  razon: string;
}

export interface Escaneo {
  proyecto: string;
  verificacion?: string;
  /** Comando de tipos, si el manifiesto declara uno. Lo usa la adaptación de test-fix. */
  typecheck?: string;
  /** Comando de lint, si lo hay. */
  lint?: string;
  /** El archivo que lleva el número de versión. Lo usa la adaptación de version-bump. */
  manifiesto?: string;
  zonas: Sugerencia[];
  superficies: string[];
  artefactos: Record<string, string>;
  /** Dónde se creará el ADR si no existe. */
  rutaAdr: string;
  adrExiste: boolean;
  componentesDir?: string;
  /** Si el repo versiona con Changesets, lo que se deduce para `changeset-review` (ADR-028). */
  changesets?: Changesets;
  /**
   * Las ramas de promoción que el repo ya conoce de `origin`, en orden. Lo
   * propone la entrevista para `ramas.promocion` (ADR-029). Sin `fetch`.
   */
  ramas?: string[];
}

export interface Changesets {
  /** Los paquetes que versiona: los del workspace con `name`, menos los de `ignore`. */
  paquetes: string[];
  /** `baseBranch` del config, o `main`. */
  base: string;
  /** Si hay workspace. Decide la convención de los tags: `<paquete>@<versión>` aunque haya un solo paquete. */
  monorepo: boolean;
  /** El tag más reciente del repo, para leer su forma. Ausente si no hay tags. */
  ultimoTag?: string;
  /** El título del PR de versiones, del paso con `changesets/action`. Ausente si no se encontró. */
  tituloPr?: string;
}

/** Lee un JSON o YAML del repo; lo que no se puede leer no detiene a init. */
function leerDato(raiz: string, ruta: string, formato: 'json' | 'yaml'): unknown {
  try {
    const texto = readFileSync(join(raiz, ruta), 'utf8');
    return formato === 'json' ? JSON.parse(texto) : parseYaml(texto);
  } catch {
    return undefined;
  }
}

const esMapa = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const cadenas = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * Changesets, si `.changeset/config.json` está: es el archivo que crea
 * `changeset init`, y sin él la herramienta no corre. Un `@changesets/cli` en
 * las dependencias sin config no cuenta.
 */
function detectarChangesets(raiz: string, lista: string[]): Changesets | undefined {
  if (!lista.includes('.changeset/config.json')) return undefined;
  const config = leerDato(raiz, '.changeset/config.json', 'json');
  const base = esMapa(config) && typeof config['baseBranch'] === 'string' ? config['baseBranch'] : 'main';
  const ignorados = cadenas(esMapa(config) ? config['ignore'] : undefined);

  // Los globs del workspace: pnpm los pone en su archivo; npm, yarn y bun, en `workspaces`.
  const raizPkg = leerDato(raiz, 'package.json', 'json');
  let globs: string[] = [];
  if (lista.includes('pnpm-workspace.yaml')) {
    const ws = leerDato(raiz, 'pnpm-workspace.yaml', 'yaml');
    globs = cadenas(esMapa(ws) ? ws['packages'] : undefined);
  } else if (esMapa(raizPkg)) {
    const ws = raizPkg['workspaces'];
    globs = cadenas(esMapa(ws) ? ws['packages'] : ws);
  }

  // Sin workspace, el único paquete es el de la raíz.
  const manifiestos = globs.length === 0
    ? ['package.json']
    : lista.filter((r) => {
        if (!r.endsWith('/package.json')) return false;
        const dentro = (g: string) => coincide(`${g.replace(/\/+$/, '')}/package.json`, r);
        return globs.some((g) => !g.startsWith('!') && dentro(g)) && !globs.some((g) => g.startsWith('!') && dentro(g.slice(1)));
      });
  const paquetes = manifiestos
    .map((m) => leerDato(raiz, m, 'json'))
    .map((pkg) => (esMapa(pkg) && typeof pkg['name'] === 'string' ? pkg['name'] : undefined))
    .filter((n): n is string => n !== undefined && !ignorados.some((i) => i === n || coincide(i, n)))
    .sort();

  const salida: Changesets = { paquetes, base, monorepo: globs.length > 0 };
  const tag = ultimoTag(raiz);
  if (tag) salida.ultimoTag = tag;
  const titulo = tituloDelPrDeVersiones(raiz, lista);
  if (titulo) salida.tituloPr = titulo;
  return salida;
}

/** El `title` del paso que usa `changesets/action` en algún flujo de `.github/workflows/`. */
function tituloDelPrDeVersiones(raiz: string, lista: string[]): string | undefined {
  for (const flujo of lista.filter((r) => coincide('.github/workflows/*.y*ml', r))) {
    const datos = leerDato(raiz, flujo, 'yaml');
    const trabajos = esMapa(datos) && esMapa(datos['jobs']) ? Object.values(datos['jobs']) : [];
    for (const trabajo of trabajos) {
      const pasos = esMapa(trabajo) && Array.isArray(trabajo['steps']) ? trabajo['steps'] : [];
      for (const paso of pasos) {
        if (!esMapa(paso) || typeof paso['uses'] !== 'string' || !paso['uses'].startsWith('changesets/action')) continue;
        const con = paso['with'];
        if (esMapa(con) && typeof con['title'] === 'string') return con['title'];
      }
    }
  }
  return undefined;
}

// Candidatas, sólo si existen en el repo. La razón la completa el humano; acá
// va una por defecto para que el archivo no nazca con huecos.
const ZONAS_CANDIDATAS: Sugerencia[] = [
  { ruta: 'migrations/', razon: 'esquema de base de datos' },
  { ruta: 'prisma/migrations/', razon: 'esquema de base de datos' },
  { ruta: 'supabase/migrations/', razon: 'esquema de base de datos' },
  { ruta: 'db/migrations/', razon: 'esquema de base de datos' },
  { ruta: 'infra/', razon: 'infraestructura' },
  { ruta: 'terraform/', razon: 'infraestructura' },
  { ruta: 'LICENSE', razon: 'licencia' },
];

const SUPERFICIES_CANDIDATAS = [
  '**/*.config.*',
  '**/schema.prisma',
  'pnpm-workspace.yaml',
  'turbo.json',
  'Dockerfile',
  'docker-compose*.yml',
  'wrangler.*',
  'vercel.json',
  'netlify.toml',
  '.github/workflows/*.yml',
];

// clave de `artefactos` → nombres posibles, en raíz o en docs/.
const ARTEFACTOS_CANDIDATOS: Record<string, string[]> = {
  agents: ['AGENTS.md'],
  arquitectura: ['ARQUITECTURA.md', 'ARCHITECTURE.md'],
  guia_diseno: ['GUIA_DISENO.md', 'GUIA_DISEÑO.md', 'DESIGN.md'],
  tech_notes: ['TECH_NOTES.md'],
  session_log: ['SESSION_LOG.md'],
  change_log: ['CHANGE_LOG.md', 'changes/CHANGE_LOG.md'],
  inventario_componentes: ['COMPONENT_LIBRARY.md', 'COMPONENTES.md', 'COMPONENTS.md'],
};

const COMPONENTES_CANDIDATOS = ['src/components/', 'components/', 'app/components/', 'packages/ui/src/components/'];

function gestorDePaquetes(archivos: Set<string>): string {
  if (archivos.has('pnpm-lock.yaml')) return 'pnpm';
  if (archivos.has('yarn.lock')) return 'yarn';
  if (archivos.has('bun.lockb') || archivos.has('bun.lock')) return 'bun';
  return 'npm';
}

/**
 * Lo que se deduce del repo. La lista de archivos viene de git por defecto;
 * `ai-first skill` en una carpeta sin git le pasa lo que hay en la raíz, y
 * alcanza para lo que esa entrevista pregunta: el nombre, los comandos y el
 * manifiesto salen de `package.json`, los lockfiles y los manifiestos, todos en
 * la raíz. Lo que necesita recorrer —zonas, superficies, componentes— sólo
 * sirve para escribir AI-FIRST.md, y ese comando no lo escribe.
 */
export function escanear(raiz: string, lista: string[] = listarArchivos(raiz)): Escaneo {
  const archivos = new Set(lista);
  const existeDir = (d: string) => lista.some((a) => a.startsWith(d));

  let proyecto = basename(raiz);
  let verificacion: string | undefined;
  let typecheck: string | undefined;
  let lint: string | undefined;
  if (archivos.has('package.json')) {
    try {
      const pkg = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8')) as {
        name?: string;
        scripts?: Record<string, string>;
      };
      if (pkg.name) proyecto = pkg.name.replace(/^@[^/]+\//, '');
      const gestor = gestorDePaquetes(archivos);
      const comando = (s: string) => `${gestor} ${s === 'test' && gestor === 'npm' ? 'test' : `run ${s}`}`;
      const pasos = ['build', 'test'].filter((s) => pkg.scripts?.[s]).map(comando);
      if (pasos.length > 0) verificacion = pasos.join(' && ');
      // `typecheck` es el nombre más común; `tsc` aparece en proyectos viejos.
      const nombreTipos = ['typecheck', 'type-check', 'tsc'].find((s) => pkg.scripts?.[s]);
      if (nombreTipos) typecheck = comando(nombreTipos);
      if (pkg.scripts?.['lint']) lint = comando('lint');
    } catch {
      // Un package.json roto no detiene el init: simplemente no se deduce nada de él.
    }
  }

  // El archivo que lleva la versión, en el orden en que se reconoce el ecosistema.
  const manifiesto = ['package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'composer.json', 'pubspec.yaml'].find((m) => archivos.has(m));

  const zonas = ZONAS_CANDIDATAS.filter((z) => (z.ruta.endsWith('/') ? existeDir(z.ruta) : archivos.has(z.ruta)));
  zonas.push({ ruta: '.env*', razon: 'credenciales' });

  const superficies = SUPERFICIES_CANDIDATAS.filter((p) => lista.some((a) => coincide(p, a)));

  const artefactos: Record<string, string> = {};
  for (const [clave, nombres] of Object.entries(ARTEFACTOS_CANDIDATOS)) {
    for (const n of nombres) {
      const candidatas = [n, `docs/${n}`];
      const hallada = candidatas.find((c) => archivos.has(c));
      if (hallada) {
        artefactos[clave] = hallada;
        break;
      }
    }
  }

  // Si no hay ADR, va a docs/: aunque el repo no tenga la carpeta, `iniciar` la
  // crea en la misma corrida para el registro de sesión y el de cambios
  // (pregunta abierta 1 de la spec, decidida por Charlie el 2026-09-18).
  const adrExistente = ['ADR.md', 'docs/ADR.md'].find((c) => archivos.has(c));
  const rutaAdr = adrExistente ?? 'docs/ADR.md';
  artefactos['adr'] = rutaAdr;

  const componentesDir = COMPONENTES_CANDIDATOS.find((d) => existeDir(d));

  const salida: Escaneo = { proyecto, zonas, superficies, artefactos, rutaAdr, adrExiste: adrExistente !== undefined };
  if (verificacion) salida.verificacion = verificacion;
  if (typecheck) salida.typecheck = typecheck;
  if (lint) salida.lint = lint;
  if (manifiesto) salida.manifiesto = manifiesto;
  if (componentesDir) salida.componentesDir = componentesDir;
  const changesets = detectarChangesets(raiz, lista);
  if (changesets) salida.changesets = changesets;
  const ramas = ordenarRamas(ramasRemotasConocidas(raiz));
  if (ramas.length > 0) salida.ramas = ramas;
  return salida;
}

/**
 * Los nombres de rama que se reconocen como de promoción, por etapa: dónde se
 * integra, dónde se prueba y lo que se publica. De cada etapa entra la primera
 * que exista. Se lee de las ramas de `origin`, no de las locales: una rama de
 * promoción que sólo existe en una máquina no promueve nada.
 */
const ETAPAS_DE_RAMAS = [
  ['dev', 'develop', 'development'],
  ['qa', 'staging', 'stage', 'test'],
  ['prod', 'production', 'main', 'master'],
];

export function ordenarRamas(conocidas: string[]): string[] {
  return ETAPAS_DE_RAMAS.map((etapa) => etapa.find((n) => conocidas.includes(n))).filter((n): n is string => n !== undefined);
}

// YAML acepta cadenas con comillas dobles al estilo JSON. Se citan todas para
// no pensar en cuál necesita comillas (`*`, `:`, `#`).
const q = (s: string) => JSON.stringify(s);

/** La carpeta del cambio en curso: lo que `init` crea y lo que `alcance.spec` apunta. */
export const CARPETA_PENDING = 'docs/changes/pending/';

export interface ExtraAiFirst {
  /** La fase que respondió la entrevista. Sin ella, el valor queda comentado como hoy. */
  fase?: string;
  /** El perfil, si se entrevistó. Ausente, la clave no se escribe. */
  perfil?: Perfil;
  /** Las respuestas que se guardan para adaptar después (ADR-026). Ausente o vacío, no se escribe. */
  adaptacion?: Record<string, string>;
  /** Las ramas de promoción que respondió la entrevista. Ausente, la clave queda comentada. */
  ramas?: string[];
}

export function generarAiFirst(e: Escaneo, hoy: string, extra: ExtraAiFirst = {}): string {
  const l: string[] = [];
  l.push('---');
  l.push('# Versión del FORMATO de este archivo, no del proyecto.');
  l.push('formato: 1');
  l.push(`proyecto: ${q(e.proyecto)}`);
  // El comentario queda en la misma columna sea cual sea la fase: un archivo
  // que se lee en un diff no debería moverse de sitio por el valor elegido.
  const fase = extra.fase ?? 'exploracion';
  l.push(`fase: ${fase.padEnd(15)}# exploracion | mvp | produccion`);
  l.push(`actualizado: ${hoy}`);
  l.push('');
  if (extra.perfil) {
    l.push('# Qué clase de producto es y en qué forma de repositorio vive. Decide qué skills');
    l.push('# se instalan y qué artefactos pide la fase de definición.');
    l.push('perfil:');
    l.push(`  producto: ${extra.perfil.producto}`);
    l.push(`  repositorio: ${extra.perfil.repositorio}`);
    l.push('');
  }
  if (extra.adaptacion && Object.keys(extra.adaptacion).length > 0) {
    l.push('# Lo que respondió la entrevista y no se puede deducir del repo. init lo usa');
    l.push('# para adaptar las skills que se instalen después. audit no lo lee.');
    l.push('adaptacion:');
    for (const [k, v] of Object.entries(extra.adaptacion)) l.push(`  ${k}: ${q(v)}`);
    l.push('');
  }
  l.push('# El comando que decide si el proyecto está sano. Lo corre el humano, no el');
  l.push('# detector: audit mide documentación, no compila nada.');
  l.push(e.verificacion ? `verificacion: ${q(e.verificacion)}` : '# verificacion: pnpm build && pnpm test');
  l.push('');
  l.push('# El camino del trabajo hasta producción, en orden: cada cambio se integra en la');
  l.push('# primera. Lo lee `ai-first ramas`, que el cierre de sesión usa para borrar las');
  l.push('# ramas que ya entraron. protegidas: patrones de ramas que tampoco se borran.');
  if (extra.ramas && extra.ramas.length > 0) {
    l.push('ramas:');
    l.push(`  promocion: [${extra.ramas.map(q).join(', ')}]`);
    l.push('#   protegidas: ["v*"]');
  } else {
    l.push('# ramas:');
    l.push(`#   promocion: [${(e.ramas && e.ramas.length > 0 ? e.ramas : ['dev', 'qa', 'prod']).join(', ')}]`);
    l.push('#   protegidas: ["v*"]');
  }
  l.push('');
  l.push('# Rutas que el agente no modifica sin aprobación explícita. El criterio es el');
  l.push('# costo de revertir un error ahí, no la importancia del archivo. Pocas, o se');
  l.push('# vuelven ruido. Revisa las sugeridas y completa la razón.');
  l.push('zonas_prohibidas:');
  for (const z of e.zonas) {
    l.push(`  - ruta: ${q(z.ruta)}`);
    l.push(`    razon: ${q(z.razon)}`);
    l.push(`    desde: ${hoy}`);
  }
  l.push('');
  l.push('# Superficies donde un cambio se presume decisión arquitectónica. Si una se toca');
  l.push('# y el ADR no gana una fila, audit emite P1. Las dependencias de producción se');
  l.push('# vigilan solas, sin declararlas.');
  if (e.superficies.length > 0) {
    l.push('superficies_de_decision:');
    for (const s of e.superficies) l.push(`  - ${q(s)}`);
  } else {
    l.push('# superficies_de_decision:');
    l.push('#   - "**/*.config.*"');
    l.push('#   - src/lib/queue.ts');
  }
  l.push('');
  l.push('# Alcance de la sesión en curso: la spec del cambio abierto (CHG-XXX), que vive');
  l.push('# en la carpeta que init acaba de crear. Requiere que la spec liste archivos en');
  l.push('# una sección «Archivos» o «Alcance», con rutas entre acentos graves. Sin spec');
  l.push('# activa el check se omite, que es lo correcto: no hay alcance que exceder.');
  l.push('alcance:');
  l.push(`  spec: ${CARPETA_PENDING}`);
  l.push('#   tolerancia: 3');
  l.push('');
  l.push('# Documentos que hablan de ESTE repo. audit verifica que lo que mencionan');
  l.push('# exista. Un check sin su artefacto se omite, nunca se aprueba.');
  l.push('artefactos:');
  for (const [k, v] of Object.entries(e.artefactos)) l.push(`  ${k}: ${q(v)}`);
  if (e.componentesDir) {
    l.push(`  # Hay componentes en ${e.componentesDir}. Para vigilar su inventario, descomenta:`);
    if (!e.artefactos['inventario_componentes']) l.push('  # inventario_componentes: docs/COMPONENTES.md');
    l.push(`  # componentes_dir: ${q(e.componentesDir)}`);
  }
  l.push('---');
  l.push('');
  l.push(`# AI-FIRST.md — ${e.proyecto}`);
  l.push('');
  l.push('> Qué gobierna a este proyecto. Las reglas que el agente obedece están en');
  l.push('> `AGENTS.md`; acá está el mapa que las herramientas verifican.');
  l.push('');
  l.push('## Notas');
  l.push('');
  for (const z of e.zonas) {
    l.push(`Por qué ${q(z.ruta).replace(/"/g, '`')} es Zona Prohibida: _(completar: qué cuesta revertir un error ahí)_.`);
    l.push('');
  }
  return l.join('\n');
}

export function generarAdr(proyecto: string): string {
  return `# Registro de decisiones — ${proyecto}

Una fila por decisión, en orden, sin borrar nunca. Una decisión entra si cumple
las tres: es difícil de revertir, tenía alternativas reales que se descartaron,
y alguien va a preguntar por qué dentro de seis meses.

Un ADR no se edita cuando cambias de opinión: se agrega uno nuevo que lo supera
y el viejo queda marcado como superado, con el enlace.

<!--
## ADR-001 — Título de la decisión

- **Fecha:** AAAA-MM-DD
- **Estado:** aceptada
- **Supera a:** —

**Contexto.** Qué pasaba y por qué había que decidir.

**Decisión.** Qué se eligió.

**Alternativas.** Qué se descartó y por qué.

**Consecuencias.** Qué cambia a partir de ahora, incluido lo incómodo.
-->
`;
}

// Las cabeceras del manual, las mismas que llevan los archivos de este repo.
export const SESSION_LOG_INICIAL = `# Session Log

> Registro cronológico de sesiones de implementación. Cada entrada documenta
> qué se hizo, qué cambió, y qué quedó pendiente.
>
> Lo escribe \`protocolo-cierre\` (Fase A); lo verifica el humano (Fase B). Sesión
> más reciente arriba. Es cronología: el estado de hoy vive en el handoff y el
> porqué de cada decisión en el registro de decisiones. Cuando pase de ~50
> entradas, las viejas se archivan en \`docs/SESSION_LOG_ARCHIVE.md\` y acá quedan
> las últimas 20.

---
`;

export const CHANGE_LOG_INICIAL = `# Registro de cambios

> Resumen permanente de cada cambio cerrado con \`protocolo-cambios\`: fecha, tipo,
> archivos, resumen y lecciones. El documento CHG-XXX vive en \`pending/\` mientras
> el cambio está en curso y se elimina al cerrarlo; acá queda su resumen.

---
`;

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

/** Las cinco sin interfaz. `skills/README.md` dice «no instales las diez el primer día». */
export const SKILLS_POR_DEFECTO = ['protocolo-features', 'protocolo-cambios', 'protocolo-cierre', 'version-bump', 'test-fix'];

export const CARPETA_HOOKS = '.githooks';
export const NOMBRE_HOOK = 'pre-push';
export const RUTA_CI = '.github/workflows/ai-first.yml';

export const CARPETA_SKILLS = '.agents/skills';
export const ENLACE_CLAUDE = '.claude/skills';

/**
 * La carpeta `skills/` del propio paquete, resuelta desde este módulo: desde
 * `dist/src/init.js` es `../../skills/`, tanto instalado en `node_modules` como
 * en este repo. No depende del directorio de trabajo.
 */
export function carpetaSkillsDelPaquete(): string {
  return fileURLToPath(new URL('../../skills/', import.meta.url));
}

/**
 * La carpeta `plantillas/` del paquete, resuelta como la de skills: desde
 * `dist/src/init.js` es `../../plantillas/`, instalado o en este repo. Son
 * archivos y no cadenas incrustadas para poder leerlos y probarlos sueltos.
 */
export function carpetaPlantillas(): string {
  return fileURLToPath(new URL('../../plantillas/', import.meta.url));
}

function leerPlantilla(nombre: string): string {
  return readFileSync(join(carpetaPlantillas(), nombre), 'utf8');
}

/** Lo que el flujo de integración continua filtra, a partir de `ramas.promocion` (CHG-029). */
export interface PuertasCi {
  /** Las ramas destino de los PR que se auditan: todas menos la de integración. */
  destinos: string[];
  /** Las ramas origen cuyo PR se salta: el commit ya pasó la puerta anterior, o sólo sube versiones. */
  saltar: string[];
}

/**
 * Un nombre que puede ir sin escapar dentro del YAML y de la expresión de
 * GitHub. Git admite más —comillas, por ejemplo—, pero una rama de promoción
 * así no se ha visto; con una, el flujo queda sin filtro, que es el de antes.
 */
const NOMBRE_SEGURO = /^[\w./-]+$/;

/**
 * Las puertas del flujo. La rama de integración no es puerta: el trabajo entra
 * a ella con un merge local (la Fase D del cierre) y lo cubre el hook. El PR de
 * una rama de promoción a la siguiente tampoco: lleva el commit que ya pasó. Y
 * con Changesets, el PR de versiones, que sólo sube números.
 */
export function puertasCi(promocion: string[] | undefined, changesets?: Changesets): PuertasCi | undefined {
  if (!promocion || promocion.length === 0) return undefined;
  const destinos = promocion.length > 1 ? promocion.slice(1) : [...promocion];
  const saltar = promocion.slice(1);
  if (changesets) saltar.push(`changeset-release/${changesets.base}`);
  if (![...destinos, ...saltar].every((r) => NOMBRE_SEGURO.test(r))) return undefined;
  return { destinos, saltar };
}

const ON_DE_LA_PLANTILLA = 'on:\n  pull_request:\n';
const JOB_DE_LA_PLANTILLA = '  auditar:\n    runs-on:';

/**
 * El flujo de integración continua: la plantilla tal cual, o con las puertas
 * si el repo declara `ramas`. Se escribe sobre el texto, no se reserializa el
 * YAML, para no perder los comentarios que explican cada paso.
 */
export function generarFlujoCi(plantilla: string, puertas: PuertasCi | undefined): string {
  if (!puertas) return plantilla;
  if (!plantilla.includes(ON_DE_LA_PLANTILLA) || !plantilla.includes(JOB_DE_LA_PLANTILLA)) {
    throw new Error('la plantilla ai-first.yml cambió de forma: generarFlujoCi ya no sabe dónde poner las puertas');
  }
  const lista = (rs: string[]) => rs.map((r) => `"${r}"`).join(', ');
  let flujo = plantilla.replace(
    ON_DE_LA_PLANTILLA,
    'on:\n' +
      '  # Las puertas de `ramas.promocion` en AI-FIRST.md: el PR hacia cada rama que\n' +
      '  # sigue a la de integración. Lo que entra a ésta lo revisa el hook pre-push.\n' +
      '  pull_request:\n' +
      `    branches: [${lista(puertas.destinos)}]\n`,
  );
  if (puertas.saltar.length > 0) {
    flujo = flujo.replace(
      JOB_DE_LA_PLANTILLA,
      '  auditar:\n' +
        '    # El PR que viene de una rama de promoción trae el commit que ya pasó la\n' +
        '    # puerta anterior: auditarlo otra vez no mide nada nuevo.\n' +
        `    if: \${{ !contains(fromJSON('[${lista(puertas.saltar)}]'), github.head_ref) }}\n` +
        '    runs-on:',
    );
  }
  return flujo;
}

/**
 * Un `ai-first.yml` que ya existía no se toca (ADR-003). Si su `pull_request`
 * corre en todo PR y el repo declara `ramas`, se sugiere el filtro. Si ya
 * filtra, o no se puede leer, no se dice nada: lo leíble y filtrado es de quien
 * lo escribió.
 */
function sugerirPuertas(raiz: string, puertas: PuertasCi | undefined): ItemInstalado | undefined {
  if (!puertas) return undefined;
  const flujo = leerDato(raiz, RUTA_CI, 'yaml');
  if (!esMapa(flujo) || !('on' in flujo)) return undefined;
  const on = flujo['on'];
  const pr = esMapa(on) ? on['pull_request'] : undefined;
  const sinFiltro = (esMapa(on) && 'pull_request' in on && (pr === null || (esMapa(pr) && !('branches' in pr)))) || on === 'pull_request';
  if (!sinFiltro) return undefined;
  const saltar =
    puertas.saltar.length > 0
      ? `, y al job «if: \${{ !contains(fromJSON('[${puertas.saltar.map((r) => `"${r}"`).join(', ')}]'), github.head_ref) }}»`
      : '';
  return {
    ruta: `${RUTA_CI} (puertas)`,
    estado: 'sugerido',
    razon: `corre en todo pull request: añade a pull_request «branches: [${puertas.destinos.join(', ')}]»${saltar}, para que audite sólo en las puertas de ramas.promocion`,
  };
}

/**
 * Los nombres de las skills de una carpeta: cada subcarpeta con un SKILL.md.
 * Sigue enlaces, porque en el repo del paquete las instaladas son enlaces.
 */
export function skillsDelPaquete(origen: string = carpetaSkillsDelPaquete()): string[] {
  return readdirSync(origen)
    .filter((n) => !n.startsWith('.') && existsSync(join(origen, n, 'SKILL.md')))
    .sort();
}

function existeAlgo(ruta: string): boolean {
  // lstat, no stat: un enlace roto también es «algo en su sitio» y no se pisa.
  try {
    lstatSync(ruta);
    return true;
  } catch {
    return false;
  }
}

function esEnlace(ruta: string): boolean {
  try {
    return lstatSync(ruta).isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * Resuelve `--skills`: `todas`, una lista con comas, o nada. Sin selección se
 * instala `porDefecto`, que son las cinco de siempre salvo que la entrevista
 * haya respondido: entonces, lo que eligió el adoptante.
 */
export function elegirSkills(
  seleccion: string[] | 'todas' | undefined,
  disponibles: string[],
  porDefecto: string[] = SKILLS_POR_DEFECTO,
): string[] {
  if (seleccion === undefined) return porDefecto.filter((s) => disponibles.includes(s));
  if (seleccion === 'todas') return disponibles;
  const nombres = [...new Set(seleccion.map((s) => s.trim()).filter(Boolean))];
  if (nombres.length === 0) throw new ErrorAiFirst('--skills necesita al menos un nombre, o «todas».');
  const desconocidas = nombres.filter((n) => !disponibles.includes(n));
  if (desconocidas.length > 0) {
    throw new ErrorAiFirst(
      `El paquete no trae ${desconocidas.length === 1 ? 'la skill' : 'las skills'} «${desconocidas.join('», «')}». Disponibles: ${disponibles.join(', ')}.`,
    );
  }
  return nombres;
}

// ---------------------------------------------------------------------------
// El bloque de AGENTS.md
// ---------------------------------------------------------------------------

export const MARCA_INICIO = '<!-- ai-first:inicio -->';
export const MARCA_FIN = '<!-- ai-first:fin -->';

// Cuándo se invoca cada skill, en una línea. Es referencia, no regla: la regla
// vive en cada SKILL.md. El orden es el del flujo de trabajo.
const CUANDO_SE_INVOCA: Record<string, string> = {
  'protocolo-arranque': 'Al principio: hay una idea o un requerimiento y todavía no hay PRD ni arquitectura',
  'protocolo-features': 'Comando, módulo o feature nuevo, antes de escribir código',
  'protocolo-cambios': 'Algo que ya funciona tiene que cambiar y el cambio cruza varias capas (backend, frontend, base de datos): ahí lleva su CHG. Documentación, renombres y cambios de una sola capa van sin CHG',
  'test-fix': 'Después de implementar, o cuando la suite falla',
  'protocolo-cierre': 'Al cerrar cualquier tramo con commits, y otra vez si después hubo más trabajo',
  'version-bump': 'Después de `protocolo-cierre`, para decidir el número de versión',
  'information-architecture': 'Al crear, mover o renombrar un módulo, ruta o ítem de navegación',
  'protocolo-ux': 'Al diseñar un feature con interfaz, antes de codear',
  'ux-writer': 'Al escribir cualquier texto visible',
  i18n: 'Al agregar textos, plantillas o catálogos',
  'ux-audit': 'Antes de mergear frontend',
};

export interface DatosBloque {
  /** Skills del paquete presentes en `.agents/skills/`, con cómo llegaron. */
  skills: { nombre: string; enlace: boolean }[];
  /** A dónde apuntan los enlaces, ya formateado para la prosa del bloque. */
  origenEnlaces: string;
  rutaAdr: string;
}

export function generarBloqueAgents(d: DatosBloque): string {
  const orden = Object.keys(CUANDO_SE_INVOCA);
  const skills = [...d.skills].sort((a, b) => {
    const ia = orden.indexOf(a.nombre);
    const ib = orden.indexOf(b.nombre);
    return (ia === -1 ? orden.length : ia) - (ib === -1 ? orden.length : ib) || a.nombre.localeCompare(b.nombre);
  });
  const enlazadas = skills.filter((s) => s.enlace).length;
  const como =
    skills.length === 0
      ? ''
      : enlazadas === 0
        ? 'copiadas del paquete `@falcux/ai-first`'
        : enlazadas === skills.length
          ? `como enlaces simbólicos a ${d.origenEnlaces}`
          : `unas copiadas del paquete y otras enlazadas a ${d.origenEnlaces}`;

  const l: string[] = [];
  // H3: el bloque suele caer dentro de una sección ajena y no debe abrir otra.
  l.push('### Metodología AI-First');
  l.push('');
  l.push('> Este bloque lo mantiene `ai-first init`; edita fuera de él. Cada corrida lo');
  l.push('> reescribe con lo que encuentra instalado.');
  l.push('');
  if (skills.length === 0) {
    l.push(`Todavía no hay skills del paquete en \`${CARPETA_SKILLS}/\`.`);
  } else {
    l.push(`Las skills están en \`${CARPETA_SKILLS}/\`, ${como}.`);
    l.push(`Claude Code las lee por \`${ENLACE_CLAUDE}\`. Se invocan **antes** de tocar nada, no después:`);
    l.push('');
    l.push('| Skill | Cuándo |');
    l.push('|---|---|');
    for (const s of skills) l.push(`| \`${s.nombre}\` | ${CUANDO_SE_INVOCA[s.nombre] ?? 'Ver su SKILL.md'} |`);
  }
  l.push('');
  l.push('Dónde escribe cada una, en el vocabulario del manual:');
  l.push('');
  l.push('| El manual dice | Acá es |');
  l.push('|---|---|');
  l.push('| Registro de sesión | `docs/SESSION_LOG.md` |');
  l.push(`| Registro de decisiones | \`${d.rutaAdr}\` |`);
  l.push(`| Cambio en curso / registro de cambios | \`${CARPETA_PENDING}\` → \`docs/changes/CHANGE_LOG.md\` |`);
  return l.join('\n');
}

export interface OpcionesBloque {
  /** Cómo nombrar el archivo en un mensaje de error. */
  archivo: string;
  /**
   * Encabezado tras el cual insertar el bloque la primera vez. Sin él, o si no
   * aparece, el bloque va al final. Lo usan los SKILL.md, donde la adaptación
   * pertenece a su sección y no al pie del archivo.
   */
  trasEncabezado?: string;
}

/**
 * Devuelve el texto con el bloque puesto: añadido si no había marcas, o con el
 * interior de las marcas reemplazado. **Fuera de las marcas no cambia una
 * letra.** Con una sola marca, o con las marcas al revés, lanza: un bloque roto
 * se arregla a mano (regla 6 de la spec del init completo).
 *
 * Es el mismo mecanismo en AGENTS.md y en un SKILL.md adaptado; lo único que
 * cambia es dónde entra la primera vez. Las marcas son el manifiesto: dicen qué
 * escribió la herramienta y qué escribió el humano, y por eso no hace falta
 * `.ai-first/manifest.json` para reescribir sin pisar nada.
 */
export function ponerBloqueMarcado(texto: string, bloque: string, opciones: OpcionesBloque): string {
  const conMarcas = `${MARCA_INICIO}\n${bloque}\n${MARCA_FIN}`;
  const i = texto.indexOf(MARCA_INICIO);
  const f = texto.indexOf(MARCA_FIN);

  if (i !== -1 && f !== -1) {
    if (f < i) throw new ErrorAiFirst(`${opciones.archivo} tiene ${MARCA_FIN} antes de ${MARCA_INICIO}. Arréglalo a mano y vuelve a correr init.`);
    return texto.slice(0, i) + conMarcas + texto.slice(f + MARCA_FIN.length);
  }
  if (i !== -1 || f !== -1) {
    throw new ErrorAiFirst(
      `${opciones.archivo} tiene la marca ${i === -1 ? MARCA_FIN : MARCA_INICIO} sin su pareja. Arréglalo a mano y vuelve a correr init.`,
    );
  }

  // Sin marcas: se inserta tras el encabezado pedido, o al final.
  if (opciones.trasEncabezado !== undefined) {
    const pos = texto.indexOf(opciones.trasEncabezado);
    if (pos !== -1) {
      const finLinea = texto.indexOf('\n', pos + opciones.trasEncabezado.length);
      const corte = finLinea === -1 ? texto.length : finLinea + 1;
      return `${texto.slice(0, corte)}\n${conMarcas}\n${texto.slice(corte)}`;
    }
  }
  const separador = texto === '' ? '' : texto.endsWith('\n') ? '\n' : '\n\n';
  return `${texto}${separador}${conMarcas}\n`;
}

/**
 * El bloque de AGENTS.md. Si el archivo no existe, lo crea con una cabecera
 * mínima y el puntero al template; si existe, delega en `ponerBloqueMarcado`.
 */
export function ponerBloqueAgents(texto: string | undefined, bloque: string, punteroAlTemplate: string): string {
  const conMarcas = `${MARCA_INICIO}\n${bloque}\n${MARCA_FIN}`;
  if (texto === undefined) {
    return `# AGENTS.md\n\n> Contexto para cualquier agente. Para completarlo, parte de ${punteroAlTemplate}.\n\n${conMarcas}\n`;
  }
  return ponerBloqueMarcado(texto, bloque, { archivo: 'AGENTS.md' });
}

// ---------------------------------------------------------------------------
// iniciar
// ---------------------------------------------------------------------------

export type EstadoItem = 'escrito' | 'saltado' | 'sugerido';

export interface ItemInstalado {
  ruta: string;
  estado: EstadoItem;
  /** Por qué se saltó cuando no es «ya existe», o qué se sugiere. */
  razon?: string;
}

/**
 * ¿Este proyecto ya está documentado? Tres señales, cualquiera basta: el
 * contrato, el archivo de agentes, o algo escrito bajo `docs/`. Es la pregunta
 * que decide si la entrevista arranca sola o se ofrece: quien llega con su PRD
 * y sus specs ya escritas no necesita que una herramienta se los vuelva a
 * preguntar.
 *
 * Se mira el listado de git, no el disco: `docs/` llena de artefactos generados
 * e ignorados no es documentación del proyecto.
 */
export function proyectoDocumentado(raiz: string): string[] {
  const archivos = listarArchivos(raiz);
  const señales: string[] = [];
  if (archivos.includes(NOMBRE_ARCHIVO)) señales.push(NOMBRE_ARCHIVO);
  if (archivos.includes('AGENTS.md')) señales.push('AGENTS.md');
  // Lo que init mismo escribe no cuenta: si contara, la segunda corrida creería
  // que el proyecto llegó documentado.
  const propios = new Set(['docs/ADR.md', 'docs/SESSION_LOG.md', 'docs/changes/CHANGE_LOG.md']);
  const enDocs = archivos.filter((a) => a.startsWith('docs/') && a.endsWith('.md') && !propios.has(a));
  señales.push(...enDocs.slice(0, 3));
  return señales;
}

/**
 * El escaneo con lo que la entrevista respondió encima. Lo deducido sólo se
 * pisa cuando hay respuesta: una respuesta vacía a «¿comando de lint?» significa
 * que no hay, y eso también es información.
 */
export function aplicarRespuestas(e: Escaneo, r: Respuestas): Escaneo {
  const salida: Escaneo = { ...e, zonas: e.zonas.filter((z) => r[`zona:${z.ruta}`] !== 'no') };
  if (r['proyecto']) salida.proyecto = r['proyecto'];
  if (r['verificacion']) salida.verificacion = r['verificacion'];
  else delete salida.verificacion;
  if (r['typecheck']) salida.typecheck = r['typecheck'];
  else delete salida.typecheck;
  if (r['lint']) salida.lint = r['lint'];
  else delete salida.lint;
  if (r['manifiesto']) salida.manifiesto = r['manifiesto'];
  else delete salida.manifiesto;
  return salida;
}

/** Las respuestas que van a `adaptacion` de AI-FIRST.md: las de `CLAVES_GUARDADAS` que se respondieron. */
export function respuestasParaGuardar(r: Respuestas): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const k of CLAVES_GUARDADAS) if (r[k] !== undefined) salida[k] = r[k];
  return salida;
}

/**
 * Las respuestas de una entrevista pasada, reconstruidas desde AI-FIRST.md:
 * el perfil, la verificación, la fase y el mapa `adaptacion`. Sin perfil no hay
 * con qué adaptar y devuelve `undefined`. Sin `adaptacion` —un repo iniciado
 * con la 0.6.x— devuelve lo que haya, y lo que falta queda fuera del bloque.
 */
export function respuestasGuardadas(contrato: AiFirst): Respuestas | undefined {
  if (!contrato.perfil) return undefined;
  const r: Respuestas = { producto: contrato.perfil.producto, repositorio: contrato.perfil.repositorio };
  if (contrato.verificacion) r['verificacion'] = contrato.verificacion;
  if (contrato.fase) r['fase'] = contrato.fase;
  for (const [k, v] of Object.entries(contrato.adaptacion ?? {})) r[k] = v;
  return r;
}

/**
 * El escaneo con los artefactos que declara el contrato encima: para adaptar
 * con lo guardado, dónde vive el ADR lo dice AI-FIRST.md, no un escaneo nuevo.
 */
function escaneoDelContrato(e: Escaneo, contrato: AiFirst): Escaneo {
  const artefactos = { ...e.artefactos };
  for (const [k, v] of Object.entries(contrato.artefactos)) if (v !== undefined) artefactos[k] = v;
  return { ...e, artefactos, rutaAdr: contrato.artefactos.adr ?? e.rutaAdr };
}

/** El contrato, o `undefined` si no existe o audit no podría leerlo. */
function leerContrato(raiz: string): { texto: string; contrato?: AiFirst } | undefined {
  const ruta = join(raiz, NOMBRE_ARCHIVO);
  if (!existsSync(ruta)) return undefined;
  const texto = readFileSync(ruta, 'utf8');
  try {
    return { texto, contrato: interpretar(texto) };
  } catch {
    return { texto };
  }
}

export interface OpcionesInit {
  raiz: string;
  hoy?: string;
  /** Enlaces simbólicos relativos en vez de copias. Para el repo del paquete y los monorepos. */
  enlazar?: boolean;
  /** `--skills`: lista de nombres, `todas`, o nada (las cinco por defecto). */
  skills?: string[] | 'todas';
  /** De dónde salen las skills. Por defecto, la carpeta del paquete. */
  origenSkills?: string;
  /**
   * Cómo entrevistar, si toca. `iniciar` no lee la terminal ni decide si hay
   * que preguntar: llama a esto con lo que encontró y recibe respuestas, o
   * `undefined` si no hubo entrevista. El CLI pasa la terminal; la suite, una
   * función que devuelve respuestas fijas.
   */
  entrevistar?: (escaneo: Escaneo, documentado: string[], alcance: AlcanceEntrevista) => Promise<Respuestas | undefined>;
  /** `--sin-hook`: no escribir el hook de git. */
  sinHook?: boolean;
  /** `--sin-ci`: no escribir el flujo de integración continua. */
  sinCi?: boolean;
  /**
   * `--hook-local`: el hook va a `.git/hooks/`, que no viaja en el clon, y la
   * configuración del repo no se toca. Por defecto va a `.githooks/`, que sí
   * viaja y se revisa en un PR.
   */
  hookLocal?: boolean;
}

export interface ResultadoInit {
  escaneo: Escaneo;
  /** Cada ítem en el orden en que se procesó. */
  items: ItemInstalado[];
  escritos: string[];
  /** Lo que ya existía y no se tocó. */
  saltados: string[];
  /** Lo que no se escribe porque el archivo ya existía; la razón dice qué añadir. */
  sugeridos: string[];
}

export async function iniciar(opciones: OpcionesInit): Promise<ResultadoInit> {
  const { raiz, enlazar = false } = opciones;

  // Una carpeta sin `.git` es un proyecto que todavía no existe, no un error de
  // uso: se inicializa y se sigue. Antes esto salía con 2 y obligaba a correr
  // `git init` a mano para poder correr el comando que configura el repo.
  const repoNuevo = !esRepoGit(raiz);
  if (repoNuevo) {
    if (!existsSync(raiz)) throw new ErrorAiFirst(`${raiz} no existe.`);
    inicializarRepo(raiz);
  }

  const hoy = opciones.hoy ?? new Date().toISOString().slice(0, 10);
  const origenSkills = opciones.origenSkills ?? carpetaSkillsDelPaquete();
  const disponibles = skillsDelPaquete(origenSkills);

  // Todo lo que puede fallar por uso, **antes de entrevistar**: un nombre de
  // skill que no existe y un bloque roto en AGENTS.md. Descubrirlo después de
  // doce preguntas sería tirar el trabajo del adoptante a la basura.
  if (opciones.skills !== undefined) elegirSkills(opciones.skills, disponibles);
  const rutaAgents = join(raiz, 'AGENTS.md');
  const agentsAntes = existsSync(rutaAgents) ? readFileSync(rutaAgents, 'utf8') : undefined;
  ponerBloqueAgents(agentsAntes, '', '');

  // La entrevista pregunta lo que ninguna bandera decidió: la bandera es una
  // respuesta dada de antemano, y preguntar encima sería pedirla dos veces.
  const alcance: AlcanceEntrevista = { hook: !opciones.sinHook && !opciones.hookLocal, ci: !opciones.sinCi };
  if (opciones.skills === undefined) alcance.skills = disponibles;

  // Las señales se miden una vez, antes de escribir nada: medidas al final
  // contarían el AGENTS.md que esta misma corrida acaba de escribir.
  const documentado = proyectoDocumentado(raiz);
  const escaneoCrudo = escanear(raiz);
  const respuestas = opciones.entrevistar ? await opciones.entrevistar(escaneoCrudo, documentado, alcance) : undefined;
  const escaneo = respuestas ? aplicarRespuestas(escaneoCrudo, respuestas) : escaneoCrudo;

  // Con entrevista, los tres protocolos más lo que el adoptante eligió, con las
  // del perfil marcadas de entrada (ADR-025). Si el entrevistador no respondió
  // la pregunta, el perfil sugiere y se instala lo sugerido; sin entrevista,
  // las cinco de siempre. `protocolo-arranque` sólo se marca al entrevistar: es
  // la skill que se usa una vez, al principio, y en un repo ya definido sobra.
  const perfil = respuestas ? perfilDe(respuestas) : undefined;
  const elegidasEnEntrevista = respuestas?.['skills'];
  const porDefecto =
    elegidasEnEntrevista !== undefined
      ? [...SKILLS_FIJAS, ...elegidasEnEntrevista.split(',').filter(Boolean)]
      : perfil
        ? [...skillsDelPerfil(perfil, escaneo.changesets !== undefined), SKILL_ARRANQUE]
        : conVersionador(SKILLS_POR_DEFECTO, escaneo.changesets !== undefined);
  const elegidas = elegirSkills(opciones.skills, disponibles, porDefecto);
  const sinHook = opciones.sinHook || respuestas?.['hook'] === 'no';
  const sinCi = opciones.sinCi || respuestas?.['ci'] === 'no';
  // AGENTS.md va a existir al terminar esta corrida, igual que el ADR: se
  // declara. El registro de sesión y el de cambios no entran: son cronología
  // que nombra lo ya retirado y el check 4 lo cobraría para siempre (ADR-015).
  escaneo.artefactos['agents'] ??= 'AGENTS.md';
  const items: ItemInstalado[] = [];
  if (repoNuevo) items.push({ ruta: '.git/', estado: 'escrito', razon: 'la carpeta no era un repositorio' });

  const escribirSiFalta = (ruta: string, contenido: string) => {
    const absoluta = join(raiz, ruta);
    if (existeAlgo(absoluta)) {
      items.push({ ruta, estado: 'saltado' });
      return false;
    }
    mkdirSync(dirname(absoluta), { recursive: true });
    writeFileSync(absoluta, contenido, 'utf8');
    items.push({ ruta, estado: 'escrito' });
    return true;
  };

  // 1. AI-FIRST.md, y lo que le falte sugerido si ya existía.
  const previo = leerContrato(raiz);
  if (previo) {
    items.push({ ruta: NOMBRE_ARCHIVO, estado: 'saltado' });
    items.push(sugerirAlcance(previo.texto));
    if (respuestas && perfil) items.push(sugerirRespuestas(previo.contrato, perfil, respuestasParaGuardar(respuestas)));
    const sugerencia = sugerirRamas(previo.contrato, respuestas ? ramasDeRespuesta(respuestas['ramas']) : escaneo.ramas);
    if (sugerencia) items.push(sugerencia);
  } else {
    const extra: ExtraAiFirst = {};
    if (respuestas?.['fase']) extra.fase = respuestas['fase'];
    if (perfil) extra.perfil = perfil;
    if (respuestas) extra.adaptacion = respuestasParaGuardar(respuestas);
    const ramas = ramasDeRespuesta(respuestas?.['ramas']);
    if (ramas) extra.ramas = ramas;
    const aiFirst = generarAiFirst(escaneo, hoy, extra);
    interpretar(aiFirst); // Lo que init escribe tiene que poder leerlo audit. Si no, es un bug de init.
    escribirSiFalta(NOMBRE_ARCHIVO, aiFirst);
  }

  // 2. El ADR.
  if (escaneo.adrExiste) items.push({ ruta: escaneo.rutaAdr, estado: 'saltado' });
  else escribirSiFalta(escaneo.rutaAdr, generarAdr(escaneo.proyecto));

  // 3. La estructura de docs/ que los protocolos asumen.
  escribirSiFalta('docs/SESSION_LOG.md', SESSION_LOG_INICIAL);
  escribirSiFalta('docs/changes/CHANGE_LOG.md', CHANGE_LOG_INICIAL);
  escribirSiFalta(`${CARPETA_PENDING}.gitkeep`, '');

  // 4. Las skills: salta entera la que exista, dice cuál (ADR-014).
  const carpetaSkills = join(raiz, CARPETA_SKILLS);
  const escritas = instalarSkills(carpetaSkills, elegidas, origenSkills, enlazar, items);

  // 4b. La adaptación: lo que la entrevista respondió, dentro de las marcas de
  // cada skill instalada. Sin entrevista, sólo las que esta corrida escribió y
  // con lo que guardó una entrevista anterior en AI-FIRST.md (ADR-026): una que
  // ya estaba puede tener la mano del humano dentro de las marcas, y esta
  // corrida no tiene nada nuevo que decirle. Sin respuestas guardadas, sólo se
  // adapta lo que en este repo sale del repo (ADR-028, CHG-027); lo demás, si
  // había AI-FIRST.md, se sugiere.
  const guardadas = !respuestas && previo?.contrato ? respuestasGuardadas(previo.contrato) : undefined;
  if (respuestas) {
    for (const nombre of elegidas) {
      items.push(adaptarSkill(carpetaSkills, nombre, respuestas, escaneo));
    }
  } else if (guardadas && previo?.contrato) {
    const delContrato = escaneoDelContrato(escaneo, previo.contrato);
    // Lo que se deduce del repo y el repo no trae —changeset-review sin
    // Changesets— no tiene nada que escribir.
    const conAlgoQueDecir = (n: string) => skillsAdaptables().includes(n) && (!seDeduceDelRepo(n, escaneo) || hayQueDeducir(n, escaneo));
    for (const nombre of escritas.filter(conAlgoQueDecir)) {
      items.push(adaptarSkill(carpetaSkills, nombre, guardadas, delContrato));
    }
  } else {
    for (const nombre of escritas.filter((n) => hayQueDeducir(n, escaneo))) items.push(adaptarSkill(carpetaSkills, nombre, {}, escaneo));
    const adaptables = escritas.filter((n) => skillsAdaptables().includes(n) && !seDeduceDelRepo(n, escaneo));
    if (previo && adaptables.length > 0) {
      // Una línea para todas: cinco sugeridos con la misma razón no dicen más.
      items.push({
        ruta: `${NOMBRE_ARCHIVO} (perfil)`,
        estado: 'sugerido',
        razon:
          `${previo.contrato ? 'no declara perfil' : 'audit no puede leerlo'}, así que quedaron sin adaptar: ${adaptables.join(', ')}. ` +
          'Corre init --entrevista para adaptarlas y guardar las respuestas',
      });
    }
  }

  // 4c. Un proyecto sin nada definido que se queda sin la skill que lo define
  // lo oye aquí, por cualquier camino que haya llegado: sin terminal, con
  // --sin-entrevista, con --skills o desmarcándola. Avisa, no instala: qué
  // reparte init por defecto no cambia (CHG-025).
  const rutaArranque = `${CARPETA_SKILLS}/${SKILL_ARRANQUE}`;
  if (documentado.length === 0 && disponibles.includes(SKILL_ARRANQUE) && !existeAlgo(join(carpetaSkills, SKILL_ARRANQUE))) {
    items.push({
      ruta: rutaArranque,
      estado: 'sugerido',
      razon:
        'el proyecto no tiene documentación todavía y esta skill no se instaló: es la que define el producto (PRD, arquitectura, specs). ' +
        `Instálala con «npx @falcux/ai-first@latest init --skills ${SKILL_ARRANQUE}».`,
    });
  }

  // 5. El enlace para Claude Code, sólo si no hay nada en su sitio (ADR-008).
  items.push(enlazarParaClaude(raiz, carpetaSkills));

  // 6. El punto de control: el mismo detector en dos sitios con tolerancias
  // distintas —el hook avisa y sólo un P0 frena; el flujo de integración
  // continua corta con `--estricto`—. docs/specs/punto-de-control.md.
  if (!sinHook) {
    const cuerpo = leerPlantilla(NOMBRE_HOOK);
    if (opciones.hookLocal) {
      const ruta = `.git/hooks/${NOMBRE_HOOK}`;
      if (escribirSiFalta(ruta, cuerpo)) chmodSync(join(raiz, ruta), 0o755);
    } else {
      const ruta = `${CARPETA_HOOKS}/${NOMBRE_HOOK}`;
      if (escribirSiFalta(ruta, cuerpo)) chmodSync(join(raiz, ruta), 0o755);
      // La configuración ajena no se pisa, igual que un archivo (ADR-003): un
      // repo con husky o lefthook ya apunta a otro sitio, y cambiárselo le
      // apagaría los hooks que ya tenía.
      const configurado = hooksPathConfigurado(raiz);
      if (configurado === undefined) {
        fijarHooksPath(raiz, CARPETA_HOOKS);
        items.push({ ruta: 'core.hooksPath', estado: 'escrito' });
      } else if (configurado === CARPETA_HOOKS) {
        items.push({ ruta: 'core.hooksPath', estado: 'saltado' });
      } else {
        items.push({
          ruta: 'core.hooksPath',
          estado: 'sugerido',
          razon: `ya apunta a ${configurado}; mueve el hook ahí o cambia la configuración a ${CARPETA_HOOKS}`,
        });
      }
    }
  }
  // Las puertas salen de las ramas que el contrato declara, o de las que la
  // entrevista acaba de responder. Las que sólo se detectan en `origin` no
  // cuentan: van comentadas al AI-FIRST.md, y el flujo no filtra por lo que el
  // contrato no dice (CHG-029).
  if (!sinCi) {
    const puertas = puertasCi(previo?.contrato?.ramas?.promocion ?? ramasDeRespuesta(respuestas?.['ramas']), escaneo.changesets);
    if (!escribirSiFalta(RUTA_CI, generarFlujoCi(leerPlantilla('ai-first.yml'), puertas))) {
      const sugerencia = sugerirPuertas(raiz, puertas);
      if (sugerencia) items.push(sugerencia);
    }
  }

  // 7. El bloque de AGENTS.md, con lo que de verdad quedó instalado.
  const instaladas = existsSync(carpetaSkills)
    ? skillsDelPaquete(carpetaSkills)
        .filter((n) => disponibles.includes(n))
        .map((nombre) => ({ nombre, enlace: esEnlace(join(carpetaSkills, nombre)) }))
    : [];
  const bloque = generarBloqueAgents({
    skills: instaladas,
    origenEnlaces: origenEnlaces(raiz, origenSkills),
    rutaAdr: escaneo.rutaAdr,
  });
  const agentsDespues = ponerBloqueAgents(agentsAntes, bloque, punteroAlTemplate(raiz, origenSkills));
  if (agentsDespues === agentsAntes) {
    items.push({ ruta: 'AGENTS.md', estado: 'saltado', razon: 'el bloque ya está al día' });
  } else {
    writeFileSync(rutaAgents, agentsDespues, 'utf8');
    items.push({ ruta: 'AGENTS.md', estado: 'escrito' });
  }

  return resultado(escaneo, items);
}

function resultado(escaneo: Escaneo, items: ItemInstalado[]): ResultadoInit {
  return {
    escaneo,
    items,
    escritos: items.filter((i) => i.estado === 'escrito').map((i) => i.ruta),
    saltados: items.filter((i) => i.estado === 'saltado').map((i) => i.ruta),
    sugeridos: items.filter((i) => i.estado === 'sugerido').map((i) => i.ruta),
  };
}

/**
 * Copia o enlaza cada skill elegida en `.agents/skills/`. La que ya existe se
 * salta entera (ADR-014). Devuelve las que escribió.
 */
function instalarSkills(carpetaSkills: string, elegidas: string[], origenSkills: string, enlazar: boolean, items: ItemInstalado[]): string[] {
  const escritas: string[] = [];
  for (const nombre of elegidas) {
    const ruta = `${CARPETA_SKILLS}/${nombre}`;
    const destino = join(carpetaSkills, nombre);
    if (existeAlgo(destino)) {
      items.push({ ruta, estado: 'saltado' });
      continue;
    }
    mkdirSync(carpetaSkills, { recursive: true });
    const fuente = join(origenSkills, nombre);
    if (enlazar) {
      // Relativo, nunca absoluto: viaja en git. Entre rutas reales, porque el
      // kernel resuelve cada `..` sobre el camino real: si la raíz vive bajo
      // un enlace —`/var` → `/private/var` en macOS— la cuenta textual de
      // `..` sale corrida y el enlace nace roto.
      symlinkSync(relative(realpathSync(dirname(destino)), realpathSync(fuente)), destino, 'dir');
    } else {
      cpSync(fuente, destino, { recursive: true, filter: (src) => basename(src) !== '.DS_Store' });
    }
    items.push({ ruta, estado: 'escrito' });
    escritas.push(nombre);
  }
  return escritas;
}

/** El enlace `.claude/skills`, sólo si no hay nada en su sitio (ADR-008). */
function enlazarParaClaude(raiz: string, carpetaSkills: string): ItemInstalado {
  const rutaEnlaceClaude = join(raiz, ENLACE_CLAUDE);
  if (existeAlgo(rutaEnlaceClaude)) {
    // Un directorio real ahí es de quien lo puso: `ln -s` habría dejado un
    // `.claude/skills/skills` que no lee nadie.
    return esEnlace(rutaEnlaceClaude)
      ? { ruta: ENLACE_CLAUDE, estado: 'saltado' }
      : { ruta: ENLACE_CLAUDE, estado: 'saltado', razon: 'es un directorio real, no un enlace; se deja como está' };
  }
  mkdirSync(dirname(rutaEnlaceClaude), { recursive: true });
  symlinkSync(relative(dirname(rutaEnlaceClaude), carpetaSkills), rutaEnlaceClaude, 'dir');
  return { ruta: ENLACE_CLAUDE, estado: 'escrito' };
}

/** Las skills cuyo cuerpo asume la estructura de `docs/` que sólo escribe `init`. */
const SKILLS_DE_METODOLOGIA = ['protocolo-arranque', 'protocolo-cambios', 'protocolo-cierre'];

export interface OpcionesSkill {
  raiz: string;
  /** Las skills a instalar. Obligatorias: no hay «las de por defecto» sin metodología. */
  nombres: string[];
  enlazar?: boolean;
  origenSkills?: string;
  /**
   * La entrevista reducida: recibe las claves que leen las skills que se van a
   * escribir y devuelve las respuestas, que no se guardan en ningún lado. Se
   * llama sólo si no hay AI-FIRST.md con perfil, o si `entrevistaForzada`.
   */
  entrevistar?: (escaneo: Escaneo, claves: string[]) => Promise<Respuestas | undefined>;
  /** `--entrevista`: preguntar aunque AI-FIRST.md tenga respuestas guardadas. */
  entrevistaForzada?: boolean;
}

/**
 * `ai-first skill`: instala skills sueltas, sin la metodología (ADR-027).
 * Escribe sólo `.agents/skills/<x>` y `.claude/skills`. No corre git init, no
 * escribe AI-FIRST.md, ni docs/, ni el bloque de AGENTS.md, ni el punto de
 * control. Adapta lo que escribe con lo guardado en AI-FIRST.md, si lo hay, o
 * con una entrevista que pregunta sólo lo que esas skills leen.
 */
export async function instalarSkillsSueltas(opciones: OpcionesSkill): Promise<ResultadoInit> {
  const { raiz, enlazar = false } = opciones;
  if (!existsSync(raiz)) throw new ErrorAiFirst(`${raiz} no existe.`);
  if (opciones.nombres.length === 0) throw new ErrorAiFirst('dime qué skills instalar: «ai-first skill test-fix», o varias separadas por comas.');

  const origenSkills = opciones.origenSkills ?? carpetaSkillsDelPaquete();
  const elegidas = elegirSkills(opciones.nombres, skillsDelPaquete(origenSkills));
  const carpetaSkills = join(raiz, CARPETA_SKILLS);
  const previo = leerContrato(raiz);
  const escaneoCrudo = escanear(raiz, esRepoGit(raiz) ? listarArchivos(raiz) : archivosDeLaRaiz(raiz));
  const escaneo = previo?.contrato ? escaneoDelContrato(escaneoCrudo, previo.contrato) : escaneoCrudo;

  // Se pregunta antes de escribir nada, y sólo por las que se van a escribir:
  // cancelar a media entrevista no deja una skill a medio adaptar.
  const adaptables = elegidas.filter((n) => !existeAlgo(join(carpetaSkills, n)) && skillsAdaptables().includes(n));
  const claves = clavesQueLeen(adaptables);
  const guardadas = previo?.contrato && respuestasGuardadas(previo.contrato);
  const entrevistadas =
    claves.length > 0 && opciones.entrevistar && (!guardadas || opciones.entrevistaForzada)
      ? await opciones.entrevistar(escaneoCrudo, claves)
      : undefined;
  const respuestas = entrevistadas ?? guardadas;

  const items: ItemInstalado[] = [];
  const escritas = instalarSkills(carpetaSkills, elegidas, origenSkills, enlazar, items);
  for (const nombre of escritas) {
    // Lo que se deduce del repo y el repo no trae —changeset-review sin
    // Changesets— no tiene nada que escribir ni que sugerir.
    if (adaptables.includes(nombre) && (!seDeduceDelRepo(nombre, escaneo) || hayQueDeducir(nombre, escaneo))) {
      items.push(
        respuestas || hayQueDeducir(nombre, escaneo)
          ? adaptarSkill(carpetaSkills, nombre, respuestas ?? {}, entrevistadas ? escaneoCrudo : escaneo)
          : {
              ruta: `${CARPETA_SKILLS}/${nombre}/SKILL.md`,
              estado: 'sugerido',
              razon: `sin respuestas con qué adaptarla: no hay ${NOMBRE_ARCHIVO} con perfil ni terminal para entrevistar. Completa a mano su «Adaptación a tu proyecto»`,
            },
      );
    }
    if (!previo && SKILLS_DE_METODOLOGIA.includes(nombre)) {
      items.push({
        ruta: `${CARPETA_SKILLS}/${nombre}`,
        estado: 'sugerido',
        razon: 'asume docs/, docs/changes/ y el ADR, que este comando no crea. Para la estructura, corre «ai-first init»',
      });
    }
  }
  items.push(enlazarParaClaude(raiz, carpetaSkills));
  return resultado(escaneo, items);
}

/** ¿La skill se adapta sólo con el repo, y el repo trae con qué? (ADR-028) */
function hayQueDeducir(nombre: string, escaneo: Escaneo): boolean {
  return seDeduceDelRepo(nombre, escaneo) && bloqueDeSkill(nombre, {}, escaneo) !== undefined;
}

/** Los archivos de la raíz, sin bajar: lo que ve `escanear` en una carpeta sin git. */
function archivosDeLaRaiz(raiz: string): string[] {
  return readdirSync(raiz, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => d.name);
}

/** ¿La repartió un workspace? Ver CHG-018 y `adaptarSkill`. */
function esCopiaDeWorkspace(texto: string): boolean {
  // La cabecera va después del frontmatter, que puede ser largo: se mira más allá
  // de las primeras líneas. El texto es la convención de la plantilla de workspace.
  return texto.split('\n', 60).some((l) => l.startsWith('<!-- COPIA DE SOLO LECTURA'));
}

/**
 * Escribe la adaptación de una skill entre sus marcas. Cuatro casos en los que
 * no se toca, y los cuatro se reportan:
 *
 *   - **La skill es un enlace.** Escribir ahí modificaría la carpeta `skills/`
 *     del paquete, que es la fuente de verdad publicada y la que el sitio sirve
 *     por raw link. Una corrida de `init --enlazar --entrevista` sobre el repo
 *     del paquete adaptaría el paquete a sí mismo, y el cambio viajaría al
 *     siguiente que lo instalara.
 *   - **No hay SKILL.md** donde debería: no es una skill, no se inventa una.
 *   - **Es copia de un workspace** (CHG-018): el sync del workspace de polirepos
 *     la reparte con una cabecera y la reescribe desde su catálogo, así que
 *     adaptarla acá se perdería en el próximo sync y, antes, su `--check` la
 *     daría por editada. Mismo defecto que el enlace: escribir donde no está la
 *     fuente.
 *   - **La entrevista no aporta nada** para esa skill.
 */
function adaptarSkill(carpetaSkills: string, nombre: string, respuestas: Respuestas, escaneo: Escaneo): ItemInstalado {
  const ruta = `${CARPETA_SKILLS}/${nombre}/SKILL.md`;
  const carpeta = join(carpetaSkills, nombre);

  if (esEnlace(carpeta)) {
    return { ruta, estado: 'sugerido', razon: 'es un enlace a la carpeta del paquete; adaptarla cambiaría la fuente, no tu copia' };
  }
  const archivo = join(carpeta, 'SKILL.md');
  if (!existsSync(archivo)) return { ruta, estado: 'saltado', razon: 'no tiene SKILL.md' };

  const antes = readFileSync(archivo, 'utf8');
  if (esCopiaDeWorkspace(antes)) {
    return { ruta, estado: 'sugerido', razon: 'es copia de solo lectura de un workspace; se adapta en su original' };
  }

  const bloque = bloqueDeSkill(nombre, respuestas, escaneo);
  if (bloque === undefined) return { ruta, estado: 'saltado', razon: 'la entrevista no aporta nada para esta skill' };

  const despues = ponerBloqueMarcado(antes, bloque, { archivo: ruta, trasEncabezado: ENCABEZADO_ADAPTACION });
  if (antes === despues) return { ruta, estado: 'saltado', razon: 'la adaptación ya está al día' };
  writeFileSync(archivo, despues, 'utf8');
  return { ruta, estado: 'escrito' };
}

/**
 * En un AI-FIRST.md que ya existía no se toca nada: si `alcance.spec` no está,
 * se sugiere la línea; si ya está, se dice y no se sugiere nada.
 */
function sugerirAlcance(texto: string): ItemInstalado {
  let declarado = false;
  try {
    declarado = interpretar(texto).alcance.spec !== undefined;
  } catch {
    // Un AI-FIRST.md que audit no puede leer no es asunto de init: se sugiere igual.
  }
  return declarado
    ? { ruta: `${NOMBRE_ARCHIVO} (alcance.spec)`, estado: 'saltado', razon: 'ya declarado' }
    : {
        ruta: `${NOMBRE_ARCHIVO} (alcance.spec)`,
        estado: 'sugerido',
        razon: `añade al frontmatter «alcance:» con «spec: ${CARPETA_PENDING}» para que el check 3 lea el cambio en curso`,
      };
}

/**
 * Con entrevista sobre un AI-FIRST.md que ya existía, lo respondido no se
 * escribe: se sugiere el YAML para pegar, en flujo para que quepa en una
 * línea. Lleva el perfil si faltaba, porque sin él la corrida siguiente
 * tampoco podría adaptar. Si ya está todo, se dice y no se sugiere nada.
 */
function sugerirRespuestas(contrato: AiFirst | undefined, perfil: Perfil, guardar: Record<string, string>): ItemInstalado {
  const ruta = `${NOMBRE_ARCHIVO} (adaptacion)`;
  if (contrato?.perfil && contrato.adaptacion) return { ruta, estado: 'saltado', razon: 'ya declarado' };
  const partes: string[] = [];
  if (!contrato?.perfil) partes.push(`«perfil: { producto: ${perfil.producto}, repositorio: ${perfil.repositorio} }»`);
  if (!contrato?.adaptacion) {
    const pares = Object.entries(guardar).map(([k, v]) => `${k}: ${q(v)}`);
    partes.push(`«adaptacion: { ${pares.join(', ')} }»`);
  }
  return {
    ruta,
    estado: 'sugerido',
    razon: `añade al frontmatter ${partes.join(' y ')} para que init adapte las skills que agregues después`,
  };
}

/**
 * Un AI-FIRST.md que ya existía no gana `ramas` (ADR-003): si la entrevista las
 * respondió o el repo las tiene en `origin`, se sugiere el YAML para pegar. Si
 * ya las declara, o no hay ninguna que sugerir, no se dice nada.
 */
function sugerirRamas(contrato: AiFirst | undefined, ramas: string[] | undefined): ItemInstalado | undefined {
  if (!contrato || contrato.ramas || !ramas || ramas.length === 0) return undefined;
  return {
    ruta: `${NOMBRE_ARCHIVO} (ramas)`,
    estado: 'sugerido',
    razon: `añade al frontmatter «ramas: { promocion: [${ramas.join(', ')}] }» para que ai-first ramas y el cierre de sesión limpien las ramas que ya entraron`,
  };
}

/**
 * Cómo nombrar en el bloque la carpeta a la que apuntan los enlaces. Dentro del
 * repo, la ruta entre acentos graves; fuera, en prosa: una ruta con `..` no la
 * resuelve el check 4 y no le dice nada a quien lee.
 */
function origenEnlaces(raiz: string, origenSkills: string): string {
  const relativa = relative(realpathSync(raiz), realpathSync(origenSkills)).replace(/\\/g, '/');
  if (relativa === '') return '`./`';
  if (relativa.startsWith('..')) return 'la carpeta skills del paquete `@falcux/ai-first`';
  return `\`${relativa}/\``;
}

/**
 * Cómo nombrar el template de AGENTS.md desde el repo. Si el paquete está
 * dentro del repo (`node_modules/`, o este mismo repo) va la ruta entre acentos
 * graves, que el check 4 puede resolver; si está fuera —la caché de npx—, va en
 * prosa, porque una ruta con `..` no la resuelve nadie.
 */
function punteroAlTemplate(raiz: string, origenSkills: string): string {
  const template = join(dirname(origenSkills.replace(/\/$/, '')), 'templates', 'AGENTS_MD_TEMPLATE.md');
  const relativa = relative(raiz, template).replace(/\\/g, '/');
  if (relativa.startsWith('..')) return 'AGENTS_MD_TEMPLATE.md, en la carpeta templates del paquete @falcux/ai-first';
  return `\`${relativa}\``;
}
