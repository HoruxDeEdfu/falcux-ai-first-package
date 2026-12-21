#!/usr/bin/env node
// Punto de entrada de `npx @falcux/ai-first`.
//
// Cuatro comandos hoy: `init`, `skill`, `audit` y `ramas`. Los otros tres del mapa v1
// —sync, adr, handoff— están mapeados en docs/HANDOFF.md y no escritos: se anuncian
// como tales en vez de fingir que corren.
//
// Códigos de salida:
//   0  sin hallazgos, o sólo P1/P2 sin `--estricto`
//   1  algún P0, o P1/P2 con `--estricto`
//   2  error de uso: no hay AI-FIRST.md, formato desconocido, no es un repo git,
//      una flag inválida, una skill que el paquete no trae, un bloque roto en AGENTS.md,
//      un AI-FIRST.md sin `ramas` para `ai-first ramas`
//
// `ai-first ramas` usa los suyos: 0 si hizo lo pedido, 1 si no pudo integrar o
// borrar, 2 de uso. Un desfase entre ramas de promoción no cambia el código.

import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ErrorAiFirst, leer as leerContrato } from './ai-first-md.js';
import { codigoDeRamas, reporteDeRamas, reporteDeRamasJson, revisarRamas } from './ramas.js';
import { auditar } from './audit.js';
import { CARPETA_SKILLS, iniciar, instalarSkillsSueltas, type Escaneo, type ItemInstalado } from './init.js';
import {
  cuantasPreguntas,
  cuantasPreguntasPara,
  entrevistar,
  entrevistarPara,
  esAfirmativo,
  formatearPregunta,
  SKILL_ARRANQUE,
  type AlcanceEntrevista,
  type Lector,
  type Respuestas,
} from './entrevista.js';
import { reporteHumano, reporteJson } from './reporte.js';

const AYUDA = `ai-first — gobierno del contexto para proyectos AI-First

Para empezar, en la raíz del proyecto:
  npx @falcux/ai-first@latest init
Sin @latest, npx puede reutilizar una versión vieja que ya tenga guardada.

Uso:
  ai-first init  [--raiz <dir>] [--enlazar] [--skills <lista>|todas]
                 [--entrevista | --sin-entrevista]
                 [--sin-hook] [--hook-local] [--sin-ci]
  ai-first skill <nombres> [--raiz <dir>] [--enlazar]
                 [--entrevista | --sin-entrevista]
  ai-first audit [opciones]
  ai-first ramas [--limpiar | --integrar <rama>] [--json] [--raiz <dir>]

init configura el repo para la metodología y nunca sobreescribe: lo que ya
existe se salta, se reporta como saltado y el comando sigue. En una carpeta que
todavía no es repositorio, corre git init y sigue. Escribe:
  - AI-FIRST.md con lo que encuentra —Zonas Prohibidas sugeridas, superficies
    de decisión, documentos existentes— y docs/ADR.md vacío.
  - docs/SESSION_LOG.md, docs/changes/CHANGE_LOG.md y docs/changes/pending/.
  - Las skills del paquete en .agents/skills/, y el enlace .claude/skills.
  - Un bloque delimitado en AGENTS.md con dónde escribe cada skill. Fuera de
    las marcas <!-- ai-first:inicio --> y <!-- ai-first:fin --> no toca nada.
  - El punto de control: .githooks/pre-push, que corre el detector sobre lo que
    se va a publicar y sólo interrumpe ante un P0, y
    .github/workflows/ai-first.yml, que lo corre con --estricto en cada pull
    request. Un core.hooksPath ya configurado no se pisa: se reporta.
Lo que no puede escribir en un archivo que ya existía lo reporta como
sugerido.

La entrevista pregunta lo que no se puede deducir —fase, perfil del producto,
comandos, secuencia de implementación— y escribe las respuestas en AI-FIRST.md
y en la sección «Adaptación a tu proyecto» de cada skill instalada, también
entre marcas. Pregunta también qué skills instalar, con las del perfil ya
marcadas y los tres protocolos siempre, y si van el hook y el flujo de CI; lo
que ya vino decidido por bandera no se pregunta. Un proyecto sin documentación se entrevista; uno que ya la tiene
recibe la oferta y por defecto se salta. Sin terminal interactiva no se
entrevista nunca. Para definir el producto —PRD, arquitectura, specs— el
paquete instala la skill protocolo-arranque, que corre tu agente.

En un repo ya configurado, init --skills <nombre> agrega una skill y la adapta
con lo que la entrevista guardó en AI-FIRST.md, sin volver a preguntar.

skill instala skills sueltas, sin la metodología: sólo .agents/skills/<nombre>
y el enlace .claude/skills, separadas por comas. No corre git init ni escribe
AI-FIRST.md, docs/, AGENTS.md ni el punto de control. Las adapta con lo que
guarda AI-FIRST.md si existe, o preguntando sólo lo que ellas leen; eso no se
guarda en ningún lado.

Opciones de init:
  --enlazar        Instala las skills como enlaces simbólicos relativos a la
                   carpeta skills/ del paquete, en vez de copiarlas. Para el
                   repo del paquete y para quien lo vendoriza en un monorepo.
                   Una skill enlazada nunca se adapta: se cambiaría la fuente.
  --skills <lista> Cuáles instalar, separadas por comas, o «todas». Por defecto,
                   las cinco sin interfaz: protocolo-features, protocolo-cambios,
                   protocolo-cierre, version-bump, test-fix; con entrevista, las
                   que se elijan en ella. Si el repo tiene
                   .changeset/config.json, changeset-review va en lugar de
                   version-bump.
  --entrevista     Entrevista aunque el proyecto ya esté documentado.
  --sin-entrevista No entrevista nunca, ni en un repo vacío.
  --sin-hook       No escribe el hook de git ni toca core.hooksPath.
  --hook-local     El hook va a .git/hooks/, que no viaja en el clon, y la
                   configuración del repo no se toca. Por defecto va a
                   .githooks/, que sí viaja y se revisa en un PR.
  --sin-ci         No escribe el flujo de integración continua.
  --raiz <dir>     Raíz del repositorio. Por defecto, el directorio actual.

Opciones de skill:
  --enlazar, --raiz        Como en init.
  --entrevista             Pregunta aunque AI-FIRST.md tenga respuestas guardadas.
  --sin-entrevista         No pregunta: sin respuestas guardadas, la skill queda
                           sin adaptar y el reporte lo dice.

Opciones de audit:
  --base <ref>     Compara el rango <ref>...HEAD (CI). Sin ella, compara el árbol
                   de trabajo contra HEAD (hook local).
  --estricto       Sale con 1 también ante P1 o P2. Sin ella, sólo ante P0.
  --registrar      Escribe el resultado en «auditoria» del frontmatter de AI-FIRST.md.
  --json           Salida en JSON en vez del reporte legible.
  --raiz <dir>     Raíz del repositorio. Por defecto, el directorio actual.
  -h, --help       Esta ayuda.
  -v, --version    La versión instalada del paquete.

ramas lee la clave «ramas» de AI-FIRST.md —promocion, el camino hasta
producción en orden, y protegidas, patrones de ramas que nunca se borran— y
trae origin antes de decidir. Sin banderas sólo reporta: qué ramas de trabajo
ya entraron y si las de promoción están sincronizadas. La sincronía nunca se
corrige: avanzar qa o prod lo decide una persona.

Opciones de ramas:
  --limpiar          Borra, en local y en origin, las ramas cuya punta ya está
                     en una de promocion o de protegidas. Nunca una de ellas, ni
                     la rama actual, ni una recién creada sin commits propios.
                     Una rama que entró por un PR con squash no se reconoce y
                     queda viva.
  --integrar <rama>  La integra con merge --no-ff en la primera de promocion,
                     la empuja y la borra en local y en origin. Con el árbol
                     sucio no empieza; con un conflicto aborta sin empujar nada.
  --json, --raiz     Como en audit.

Puntaje: entropía = min(100, 40·P0 + 20·P1 + 8·P2). Más alto es peor.
`;

const NO_ESCRITOS = new Set(['sync', 'adr', 'handoff']);

/**
 * La versión del package.json del paquete instalado, leída en ejecución desde
 * el módulo (dist/src/cli.js → ../../package.json), igual que init resuelve
 * skills/. Así no hay constante que sincronizar en cada version-bump.
 */
export function versionDelPaquete(): string {
  const ruta = fileURLToPath(new URL('../../package.json', import.meta.url));
  const { version } = JSON.parse(readFileSync(ruta, 'utf8')) as { version: string };
  return version;
}

/**
 * ¿Se puede entrevistar? Hace falta terminal en las dos direcciones: sin
 * entrada, la pregunta se queda esperando una respuesta que nadie va a
 * escribir, y en CI eso es un trabajo colgado hasta el timeout.
 */
function hayTerminal(): boolean {
  return Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY);
}

/**
 * Conduce la entrevista sobre la terminal, decidiendo antes si toca.
 *
 *   - Un proyecto **sin documentación** se entrevista sin preguntar: es el caso
 *     del repo que todavía no existe, y preguntar «¿entrevisto?» a quien acaba
 *     de crear una carpeta vacía es un paso sin información.
 *   - Un proyecto **ya documentado** —el que llega con su PRD y sus specs
 *     escritas— no se entrevista salvo que lo pidan: se dice qué se encontró y
 *     se ofrece, con saltar como valor por defecto.
 */
async function entrevistaEnTerminal(escaneo: Escaneo, documentado: string[], alcance: AlcanceEntrevista): Promise<Respuestas | undefined> {
  const cancelada =
    'entrevista cancelada. No se escribió nada más; el repositorio quedó inicializado si no lo estaba. Vuelve a correr `ai-first init` cuando quieras, o usa --sin-entrevista.';
  return conTerminal(cancelada, async (preguntar, leer) => {
    if (documentado.length > 0) {
      process.stdout.write(
        `\nEste proyecto ya trae documentación: ${documentado.join(', ')}.\n` +
          'Las skills se instalan igual; la entrevista sólo sirve para adaptarlas.\n',
      );
      const respuesta = await preguntar('¿Entrevistar de todos modos? [s/N] ');
      if (!esAfirmativo(respuesta)) {
        process.stdout.write('Sin entrevista. Se instala y se configura lo que falte.\n\n');
        return undefined;
      }
    }

    process.stdout.write(
      `\n${cuantasPreguntas(escaneo, alcance)} preguntas, todas con un valor por defecto entre corchetes: Enter lo acepta.\n` +
        'Se escriben en AI-FIRST.md y en la sección «Adaptación a tu proyecto» de cada skill.\n\n',
    );
    return await entrevistar(escaneo, leer, alcance);
  });
}

/** La entrevista de `ai-first skill`: sólo lo que leen las skills elegidas, y no se guarda. */
async function entrevistaReducidaEnTerminal(escaneo: Escaneo, claves: string[]): Promise<Respuestas> {
  const cancelada = 'entrevista cancelada. No se escribió nada. Vuelve a correr `ai-first skill` cuando quieras, o usa --sin-entrevista.';
  return conTerminal(cancelada, async (_preguntar, leer) => {
    process.stdout.write(
      `\n${cuantasPreguntasPara(escaneo, claves)} preguntas, todas con un valor por defecto entre corchetes: Enter lo acepta.\n` +
        'Se escriben sólo en la sección «Adaptación a tu proyecto» de cada skill.\n\n',
    );
    return await entrevistarPara(escaneo, leer, claves);
  });
}

/**
 * Abre la terminal, le pasa a `fn` cómo preguntar una línea y cómo leer una
 * pregunta de la entrevista, y la cierra pase lo que pase.
 */
async function conTerminal<T>(cancelada: string, fn: (preguntar: (texto: string) => Promise<string>, leer: Lector) => Promise<T>): Promise<T> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  // Ctrl+C, Ctrl+D o una entrada que se acaba a media entrevista: readline
  // lanza un AbortError, y sin esto el adoptante vería un stack trace de Node
  // en vez de saber qué pasó y qué quedó escrito.
  const preguntar = async (texto: string): Promise<string> => {
    try {
      return await rl.question(texto);
    } catch {
      throw new ErrorAiFirst(cancelada);
    }
  };
  const leer: Lector = async (p) => {
    process.stdout.write(`${formatearPregunta(p)}\n`);
    const respuesta = await preguntar('> ');
    process.stdout.write('\n');
    return respuesta;
  };
  try {
    return await fn(preguntar, leer);
  } finally {
    rl.close();
  }
}

function lineaDeItem(item: ItemInstalado): string {
  const estado = item.estado.padEnd(8);
  if (item.estado === 'escrito') return `  ${estado} ${item.ruta}`;
  if (item.estado === 'saltado') return `  ${estado} ${item.ruta} (${item.razon ?? 'ya existe'})`;
  return `  ${estado} ${item.ruta} — ${item.razon ?? ''}`;
}

/**
 * Traduce los errores de `parseArgs` a un mensaje propio. Sin esto llegaban al
 * manejador final como `TypeError` y se imprimían con la traza de Node, en
 * inglés, para algo tan común como una opción mal escrita (CHG-014).
 */
function errorDeOpciones(error: unknown): ErrorAiFirst | undefined {
  const codigo = (error as { code?: unknown } | null)?.code;
  if (typeof codigo !== 'string' || !codigo.startsWith('ERR_PARSE_ARGS_')) return undefined;
  const mensaje = error instanceof Error ? error.message : '';
  const opcion = /'([^' ]+)/.exec(mensaje)?.[1] ?? 'una opción';
  const ayuda = 'Las opciones de cada comando están en «ai-first --help».';
  if (codigo === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') return new ErrorAiFirst(`opción desconocida: «${opcion}». ${ayuda}`);
  if (codigo === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE' && /argument missing/.test(mensaje)) {
    return new ErrorAiFirst(`«${opcion}» necesita un valor. ${ayuda}`);
  }
  if (codigo === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') return new ErrorAiFirst(`«${opcion}» no lleva valor. ${ayuda}`);
  return new ErrorAiFirst(`${mensaje} ${ayuda}`);
}

function leerOpciones(argv: string[]) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        base: { type: 'string' },
        estricto: { type: 'boolean', default: false },
        registrar: { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
        raiz: { type: 'string' },
        enlazar: { type: 'boolean', default: false },
        skills: { type: 'string' },
        entrevista: { type: 'boolean', default: false },
        'sin-entrevista': { type: 'boolean', default: false },
        'sin-hook': { type: 'boolean', default: false },
        'hook-local': { type: 'boolean', default: false },
        'sin-ci': { type: 'boolean', default: false },
        limpiar: { type: 'boolean', default: false },
        integrar: { type: 'string' },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
    });
  } catch (error) {
    throw errorDeOpciones(error) ?? error;
  }
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = leerOpciones(argv);

  if (values.version) {
    process.stdout.write(`${versionDelPaquete()}\n`);
    return 0;
  }

  const comando = positionals[0];

  if (values.help || comando === undefined) {
    process.stdout.write(AYUDA);
    return comando === undefined && !values.help ? 2 : 0;
  }

  if (NO_ESCRITOS.has(comando)) {
    process.stderr.write(`«${comando}» está mapeado pero todavía no existe. Ver docs/HANDOFF.md, Parte B.\n`);
    return 2;
  }

  const raiz = resolve(values.raiz ?? process.cwd());

  if (comando === 'init' || comando === 'skill') {
    if (values.entrevista && values['sin-entrevista']) {
      process.stderr.write('--entrevista y --sin-entrevista se contradicen: elige una.\n');
      return 2;
    }
    if (values.entrevista && !hayTerminal()) {
      process.stderr.write('--entrevista necesita una terminal interactiva, y acá no la hay.\n');
      return 2;
    }
  }

  if (comando === 'skill') {
    // Las opciones se leen juntas para todos los comandos, así que las que
    // no son de `skill` se rechazan acá: hablan de piezas que no escribe.
    const ajenas = ['skills', 'sin-hook', 'hook-local', 'sin-ci', 'base', 'estricto', 'registrar', 'json', 'limpiar', 'integrar'] as const;
    const ajena = ajenas.find((o) => values[o] !== undefined && values[o] !== false);
    if (ajena) {
      process.stderr.write(`«--${ajena}» no es de «skill», que acepta --raiz, --enlazar, --entrevista y --sin-entrevista.\n`);
      return 2;
    }
    const nombres = positionals.slice(1).flatMap((p) => p.split(',')).filter(Boolean);
    if (nombres.length === 0) {
      process.stderr.write('Dime qué skills instalar: «ai-first skill test-fix», o varias separadas por comas.\n');
      return 2;
    }

    const opcionesSkill: Parameters<typeof instalarSkillsSueltas>[0] = {
      raiz,
      nombres,
      enlazar: values.enlazar,
      entrevistaForzada: values.entrevista,
    };
    if (!values['sin-entrevista'] && hayTerminal()) opcionesSkill.entrevistar = entrevistaReducidaEnTerminal;

    const { escaneo, items } = await instalarSkillsSueltas(opcionesSkill);
    const salida = [
      `ai-first skill — ${escaneo.proyecto}`,
      '',
      ...items.map(lineaDeItem),
      '',
      '  Sólo skills: ni AI-FIRST.md, ni docs/, ni AGENTS.md, ni punto de control. Para la metodología, `ai-first init`.',
      '',
    ];
    process.stdout.write(salida.join('\n'));
    return 0;
  }

  if (comando === 'init') {

    if (values['sin-hook'] && values['hook-local']) {
      process.stderr.write('--sin-hook y --hook-local se contradicen: elige una.\n');
      return 2;
    }
    const opcionesInit: Parameters<typeof iniciar>[0] = {
      raiz,
      enlazar: values.enlazar,
      sinHook: values['sin-hook'],
      hookLocal: values['hook-local'],
      sinCi: values['sin-ci'],
    };
    if (values.skills !== undefined) opcionesInit.skills = values.skills === 'todas' ? 'todas' : values.skills.split(',');

    // Sin terminal se procede como con --sin-entrevista, en vez de colgarse
    // esperando una respuesta que nadie va a escribir.
    const puedeEntrevistar = !values['sin-entrevista'] && hayTerminal();
    if (puedeEntrevistar) {
      opcionesInit.entrevistar = values.entrevista
        ? (escaneo, _documentado, alcance) => entrevistaEnTerminal(escaneo, [], alcance)
        : entrevistaEnTerminal;
    }

    const { escaneo, items, sugeridos } = await iniciar(opcionesInit);
    // La lista lleva el detalle y el comando; esta línea, lo que se lee al
    // final de un reporte largo (CHG-025).
    const sinArranque = sugeridos.includes(`${CARPETA_SKILLS}/${SKILL_ARRANQUE}`)
      ? [`  Proyecto sin documentación y sin ${SKILL_ARRANQUE}: ver «sugerido» arriba.`, '']
      : [];
    const salida = [
      `ai-first init — ${escaneo.proyecto}`,
      '',
      ...items.map(lineaDeItem),
      '',
      ...(values['sin-entrevista'] || hayTerminal() ? [] : ['  Sin entrevista: no hay terminal interactiva.', '']),
      ...sinArranque,
      `  ${escaneo.zonas.length} Zona${escaneo.zonas.length === 1 ? '' : 's'} Prohibida${escaneo.zonas.length === 1 ? '' : 's'} sugerida${escaneo.zonas.length === 1 ? '' : 's'}: ${escaneo.zonas.map((z) => z.ruta).join(', ')}`,
      `  ${escaneo.superficies.length} superficie${escaneo.superficies.length === 1 ? '' : 's'} de decisión: ${escaneo.superficies.join(', ') || '—'}`,
      `  ${Object.keys(escaneo.artefactos).length} artefactos declarados`,
      '',
      'Revisa AI-FIRST.md —sobre todo las razones de cada zona— y AGENTS.md, y luego corre `ai-first audit`.',
      '',
    ];
    process.stdout.write(salida.join('\n'));
    return 0;
  }

  if (comando === 'ramas') {
    const propias = new Set(['limpiar', 'integrar', 'json', 'raiz', 'help', 'version']);
    const ajena = Object.entries(values).find(([k, v]) => !propias.has(k) && v !== undefined && v !== false)?.[0];
    if (ajena) {
      process.stderr.write(`«--${ajena}» no es de «ramas», que acepta --limpiar, --integrar <rama>, --json y --raiz.\n`);
      return 2;
    }
    if (values.limpiar && values.integrar !== undefined) {
      process.stderr.write('--limpiar y --integrar se contradicen: integra primero y limpia en otra corrida.\n');
      return 2;
    }
    const contrato = await leerContrato(raiz);
    if (!contrato.ramas) {
      throw new ErrorAiFirst(
        'AI-FIRST.md no declara «ramas». Añade al frontmatter «ramas: { promocion: [dev, qa, prod] }» con las ramas de tu repo, en orden hasta producción.',
      );
    }
    const opcionesRamas: Parameters<typeof revisarRamas>[2] = { limpiar: values.limpiar };
    if (values.integrar !== undefined) opcionesRamas.integrar = values.integrar;
    const informe = revisarRamas(raiz, contrato.ramas, opcionesRamas);
    process.stdout.write((values.json ? reporteDeRamasJson(informe) : reporteDeRamas(informe, contrato.proyecto ?? '')) + '\n');
    return codigoDeRamas(informe);
  }

  if (comando !== 'audit') {
    process.stderr.write(`Comando desconocido: «${comando}».\n\n${AYUDA}`);
    return 2;
  }
  const opciones: Parameters<typeof auditar>[0] = { raiz, estricto: values.estricto, registrar: values.registrar };
  if (values.base) opciones.base = values.base;

  const informe = await auditar(opciones);

  if (values.json) process.stdout.write(reporteJson(informe) + '\n');
  else process.stdout.write(reporteHumano(informe, { color: process.stdout.isTTY ?? false }) + '\n');

  return informe.codigoDeSalida;
}

main(process.argv.slice(2)).then(
  (codigo) => process.exit(codigo),
  (error: unknown) => {
    const mensaje = error instanceof ErrorAiFirst ? error.message : error instanceof Error ? error.stack ?? error.message : String(error);
    process.stderr.write(`ai-first: ${mensaje}\n`);
    process.exit(2);
  },
);
