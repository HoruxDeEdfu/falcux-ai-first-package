// La entrevista de `init`: qué se pregunta, en qué orden y qué se deduce del
// repo para no preguntarlo dos veces.
//
// Las preguntas son **datos**, no llamadas a la terminal. `entrevistar` recibe
// cómo leer una respuesta, así que la suite la corre entera sin TTY y el CLI
// inyecta la lectura real. Es la misma razón por la que `escanear` no imprime:
// lo que decide y lo que dibuja son cosas distintas.
//
// Nada de acá llama a un modelo. La entrevista recoge lo verificable —nombre,
// fase, perfil, comandos, zonas—; definir el producto es trabajo de la skill
// `protocolo-arranque`, que ejecuta el agente del adoptante.

import { PRODUCTOS, REPOSITORIOS, type Perfil, type Producto, type Repositorio } from './ai-first-md.js';
import type { Escaneo } from './init.js';

export type TipoPregunta = 'texto' | 'opcion' | 'confirmacion' | 'seleccion';

export interface Opcion {
  valor: string;
  etiqueta: string;
}

export interface Pregunta {
  clave: string;
  enunciado: string;
  tipo: TipoPregunta;
  /** Obligatorias en las de tipo «opcion» y «seleccion»; el resto no las usa. */
  opciones?: Opcion[];
  /**
   * Lo que queda si el adoptante contesta con Enter. Siempre hay uno. En una
   * «seleccion» son los valores marcados, separados por comas.
   */
  porDefecto: string;
  /** Una línea de contexto, para que la respuesta no se adivine. */
  ayuda?: string;
}

export type Respuestas = Record<string, string>;

// ---------------------------------------------------------------------------
// Las secuencias de implementación
// ---------------------------------------------------------------------------

/**
 * La secuencia que `protocolo-features` recorre. La skill viene con la
 * hexagonal, que es la del proyecto donde nació la metodología; el warning de
 * su sección de adaptación existe justamente porque no le sirve a todo el
 * mundo. Acá se elige una y se escribe en la skill instalada.
 */
export interface Secuencia {
  valor: string;
  etiqueta: string;
  pasos: string[];
  /** Perfiles de producto a los que se ofrece. */
  productos: Producto[];
}

export const SECUENCIAS: Secuencia[] = [
  {
    valor: 'hexagonal',
    etiqueta: 'Hexagonal: dominio, aplicación, infraestructura',
    pasos: ['schema o migración', 'dominio', 'aplicación', 'infraestructura backend', 'compartido', 'interfaz', 'pruebas'],
    productos: ['saas', 'api', 'movil'],
  },
  {
    valor: 'capas-web',
    etiqueta: 'Web con backend gestionado: schema, servidor, interfaz',
    pasos: ['schema', 'consultas y acciones de servidor', 'componentes', 'ruta o página', 'pruebas'],
    productos: ['saas', 'landing', 'movil'],
  },
  {
    valor: 'vertical',
    etiqueta: 'Vertical por feature: cada feature completa de punta a punta',
    pasos: ['contrato de la feature', 'datos', 'lógica', 'interfaz', 'pruebas'],
    productos: ['saas', 'api', 'movil', 'landing'],
  },
  {
    valor: 'contenido',
    etiqueta: 'Contenido primero: copia, componentes, página',
    pasos: ['contenido y copia', 'componentes', 'página', 'pruebas'],
    productos: ['landing'],
  },
  {
    valor: 'contrato-cli',
    etiqueta: 'Contrato primero: el contrato, el dominio, la interfaz de línea',
    pasos: ['contrato', 'dominio', 'aplicación', 'interfaz de línea de comandos', 'pruebas'],
    productos: ['cli', 'api'],
  },
];

export function secuenciasDe(producto: Producto): Secuencia[] {
  return SECUENCIAS.filter((s) => s.productos.includes(producto));
}

export function secuenciaPorValor(valor: string): Secuencia | undefined {
  return SECUENCIAS.find((s) => s.valor === valor);
}

// ---------------------------------------------------------------------------
// El perfil decide qué se instala y qué artefactos tienen sentido
// ---------------------------------------------------------------------------

/** Las cinco de siempre, que no dependen de tener interfaz. */
export const SKILLS_BASE = ['protocolo-features', 'protocolo-cambios', 'protocolo-cierre', 'version-bump', 'test-fix'];

/** La skill que conduce la definición. Se instala sólo cuando se entrevista. */
export const SKILL_ARRANQUE = 'protocolo-arranque';

/**
 * Los tres protocolos que sostienen la metodología. La entrevista no los
 * ofrece para desmarcar: sin ellos no hay CHG, ni cierre, ni secuencia
 * (ADR-025). `--skills` sí puede dejarlos fuera; quien la escribe lo decidió.
 */
export const SKILLS_FIJAS = ['protocolo-features', 'protocolo-cambios', 'protocolo-cierre'];

const SKILLS_UX = ['protocolo-ux', 'ux-writer', 'ux-audit'];

/** La que revisa los changesets. Con Changesets, ocupa el lugar de `version-bump` (ADR-028). */
export const SKILL_CHANGESETS = 'changeset-review';

/**
 * Las mismas skills con la que versiona en su sitio: `changeset-review` en vez
 * de `version-bump` cuando el repo versiona con Changesets, que escribe los
 * números por su cuenta.
 */
export function conVersionador(skills: string[], changesets: boolean): string[] {
  // Siempre una copia: quien la recibe le agrega las de su perfil.
  return skills.map((s) => (changesets && s === 'version-bump' ? SKILL_CHANGESETS : s));
}

/** Qué skills tiene sentido instalar para este perfil, antes de aplicar `--skills`. */
export function skillsDelPerfil(perfil: Perfil, changesets = false): string[] {
  const salida = conVersionador(SKILLS_BASE, changesets);
  if (perfil.producto === 'saas' || perfil.producto === 'movil') {
    salida.push(...SKILLS_UX, 'information-architecture');
  } else if (perfil.producto === 'landing') {
    salida.push(...SKILLS_UX);
  }
  return salida;
}

export interface Artefacto {
  /** El template del paquete del que sale. */
  template: string;
  /** Dónde se escribe en el proyecto. */
  destino: string;
  /** Por qué este perfil lo necesita. */
  razon: string;
}

/**
 * Qué artefactos produce la fase de definición para este perfil. Lo consulta la
 * skill `protocolo-arranque`; el comando no escribe ninguno de estos, porque
 * todos necesitan un modelo que los redacte.
 */
export function artefactosDelPerfil(perfil: Perfil): Artefacto[] {
  const salida: Artefacto[] = [
    { template: 'PRD_TEMPLATE.md', destino: 'docs/PRD.md', razon: 'qué se construye y para quién' },
    { template: 'ARQUITECTURA_TEMPLATE.md', destino: 'docs/ARQUITECTURA.md', razon: 'componentes, límites y el diagrama' },
  ];

  if (perfil.producto === 'landing') {
    salida.push({ template: 'SPEC_MODULO_TEMPLATE.md', destino: 'docs/specs/sitio.md', razon: 'una sola spec: una landing no tiene módulos' });
  } else {
    salida.push({ template: 'SPEC_MODULO_TEMPLATE.md', destino: 'docs/specs/<modulo>.md', razon: 'una spec por módulo, antes de implementarlo' });
  }

  if (tieneInterfaz(perfil.producto)) {
    salida.push(
      { template: 'GUIA_DISENO_TEMPLATE.md', destino: 'docs/GUIA_DISENO.md', razon: 'tokens, tipografía y estados' },
      { template: 'COMPONENT_LIBRARY_TEMPLATE.md', destino: 'docs/COMPONENTES.md', razon: 'el inventario que el check 5 vigila' },
    );
  }

  salida.push({ template: 'TECH_NOTES_TEMPLATE.md', destino: 'docs/TECH_NOTES.md', razon: 'las cicatrices: lo que costó y no se repite' });
  return salida;
}

export function tieneInterfaz(producto: Producto): boolean {
  return producto === 'saas' || producto === 'landing' || producto === 'movil';
}

// ---------------------------------------------------------------------------
// El catálogo de preguntas
// ---------------------------------------------------------------------------

/** Una línea por skill, para elegir sin abrir cada SKILL.md. */
const ETIQUETA_SKILL: Record<string, string> = {
  'version-bump': 'propone el número de versión según SemVer',
  'test-fix': 'corre las pruebas de lo tocado y corrige lo mecánico',
  'protocolo-arranque': 'define el producto: PRD, arquitectura y specs',
  'protocolo-ux': 'reglas de interacción: modales, formularios, estados',
  'ux-writer': 'tono, glosario y textos de la interfaz',
  'ux-audit': 'auditoría de la interfaz ya construida',
  'information-architecture': 'qué es cada cosa, cómo se llama y dónde vive',
  i18n: 'internacionalización en interfaz, correos y datos',
  [SKILL_CHANGESETS]: 'revisa los changesets pendientes contra el diff antes de publicar',
};

const ETIQUETA_PRODUCTO: Record<Producto, string> = {
  saas: 'Producto SaaS o aplicación web con sesión',
  landing: 'Landing o sitio de contenido',
  api: 'API o servicio sin interfaz',
  cli: 'Herramienta de línea de comandos o librería',
  movil: 'Aplicación móvil',
};

const ETIQUETA_REPOSITORIO: Record<Repositorio, string> = {
  unico: 'Un repo con una sola aplicación',
  monorepo: 'Un repo con varios paquetes',
  multiple: 'Uno de varios repos (front, back, APIs)',
};

const FASES: Opcion[] = [
  { valor: 'exploracion', etiqueta: 'Exploración: todavía se está averiguando qué construir' },
  { valor: 'mvp', etiqueta: 'MVP: hay alcance y se está construyendo' },
  { valor: 'produccion', etiqueta: 'Producción: hay usuarios y romper cuesta' },
];

/**
 * Las preguntas que no dependen de otra respuesta. Las que sí —la secuencia,
 * que depende del producto— las arma `preguntasDependientes`.
 */
export function preguntasBase(e: Escaneo): Pregunta[] {
  // Con Changesets, los manifiestos los escribe `changeset version`: no hay
  // un archivo de versión que preguntar (ADR-028).
  return preguntasDeTodas(e).filter((p) => !(e.changesets && p.clave === 'manifiesto'));
}

function preguntasDeTodas(e: Escaneo): Pregunta[] {
  return [
    {
      clave: 'proyecto',
      enunciado: '¿Cómo se llama el proyecto?',
      tipo: 'texto',
      porDefecto: e.proyecto,
    },
    {
      clave: 'fase',
      enunciado: '¿En qué fase está?',
      tipo: 'opcion',
      opciones: FASES,
      porDefecto: 'exploracion',
      ayuda: 'La fase no cambia ninguna verificación; la lee quien abre el archivo.',
    },
    {
      clave: 'producto',
      enunciado: '¿Qué clase de producto es?',
      tipo: 'opcion',
      opciones: PRODUCTOS.map((p) => ({ valor: p, etiqueta: ETIQUETA_PRODUCTO[p] })),
      porDefecto: 'saas',
      ayuda: 'Sugiere qué skills instalar y decide qué artefactos pide la fase de definición.',
    },
    {
      clave: 'repositorio',
      enunciado: '¿Qué forma tiene el repositorio?',
      tipo: 'opcion',
      opciones: REPOSITORIOS.map((r) => ({ valor: r, etiqueta: ETIQUETA_REPOSITORIO[r] })),
      porDefecto: 'unico',
    },
    {
      clave: 'verificacion',
      enunciado: '¿Qué comando decide que el proyecto está sano?',
      tipo: 'texto',
      porDefecto: e.verificacion ?? 'pnpm test',
      ayuda: 'Lo corre el humano antes de cerrar, no el detector.',
    },
    {
      clave: 'typecheck',
      enunciado: '¿Y el de tipos? Enter si no hay.',
      tipo: 'texto',
      porDefecto: e.typecheck ?? '',
    },
    {
      clave: 'lint',
      enunciado: '¿Y el de lint? Enter si no hay.',
      tipo: 'texto',
      porDefecto: e.lint ?? '',
    },
    {
      clave: 'agentes',
      enunciado: '¿Trabajas con varios agentes en paralelo?',
      tipo: 'confirmacion',
      porDefecto: 'no',
      ayuda: 'Si no, la sección de división por agentes se retira de la skill de features.',
    },
    {
      clave: 'manifiesto',
      enunciado: '¿Qué archivo lleva el número de versión?',
      tipo: 'texto',
      porDefecto: e.manifiesto ?? 'package.json',
      ayuda: 'Lo lee version-bump. En otros ecosistemas es pyproject.toml, Cargo.toml o el .csproj.',
    },
  ];
}

/** La secuencia depende del producto ya respondido. */
export function preguntaDeSecuencia(producto: Producto): Pregunta {
  const opciones = secuenciasDe(producto).map((s) => ({ valor: s.valor, etiqueta: s.etiqueta }));
  return {
    clave: 'secuencia',
    enunciado: '¿En qué orden se implementa una feature?',
    tipo: 'opcion',
    opciones,
    porDefecto: opciones[0]?.valor ?? 'vertical',
    ayuda: 'Lo que importa es que sea estricta y de adentro hacia afuera, no las capas concretas.',
  };
}

/**
 * Las skills que se pueden elegir, con las que el perfil sugiere ya marcadas.
 * Las fijas no se ofrecen: la ayuda dice que van siempre. De los dos
 * versionadores se ofrece sólo el del repo: con Changesets, `changeset-review`
 * va en lugar de `version-bump`, no junto a ella (ADR-028, CHG-028).
 */
export function preguntaDeSkills(disponibles: string[], perfil: Perfil, changesets = false): Pregunta {
  const otroVersionador = changesets ? 'version-bump' : SKILL_CHANGESETS;
  const opcionales = disponibles.filter((n) => !SKILLS_FIJAS.includes(n) && n !== otroVersionador);
  const sugeridas = [...skillsDelPerfil(perfil, changesets), SKILL_ARRANQUE].filter((n) => opcionales.includes(n));
  return {
    clave: 'skills',
    enunciado: '¿Qué skills instalo, además de los protocolos?',
    tipo: 'seleccion',
    opciones: opcionales.map((n) => ({ valor: n, etiqueta: ETIQUETA_SKILL[n] ? `${n} — ${ETIQUETA_SKILL[n]}` : n })),
    porDefecto: sugeridas.join(','),
    ayuda:
      `Siempre van ${SKILLS_FIJAS.join(', ')}. Las marcadas las sugiere el producto.\n` +
      '  Un número marca o desmarca su casilla; «ninguna» las desmarca todas. Enter confirma.',
  };
}

/** El punto de control: una confirmación por cada pieza que no vino decidida por bandera. */
export function preguntasDePuntoDeControl(alcance: AlcanceEntrevista): Pregunta[] {
  const salida: Pregunta[] = [];
  if (alcance.hook) {
    salida.push({
      clave: 'hook',
      enunciado: '¿Instalo el hook de git?',
      tipo: 'confirmacion',
      porDefecto: 'si',
      ayuda: 'Un pre-push en .githooks/ que corre el detector antes de publicar y sólo frena ante un P0.',
    });
  }
  if (alcance.ci) {
    salida.push({
      clave: 'ci',
      enunciado: '¿Escribo el flujo de integración continua?',
      tipo: 'confirmacion',
      porDefecto: 'si',
      ayuda: '.github/workflows/ai-first.yml, que corre el detector con --estricto en los pull request. Si declaras ramas, sólo en los que van a las ramas que siguen a la de integración.',
    });
  }
  return salida;
}

/**
 * Las ramas por las que pasa el trabajo hasta producción, para `ai-first
 * ramas` (ADR-029). El valor por defecto son las que el repo ya conoce de
 * `origin`; sin ninguna, vacío: lo que no se sabe no se inventa.
 */
export function preguntaDeRamas(e: Escaneo): Pregunta {
  return {
    clave: 'ramas',
    enunciado: '¿Por qué ramas pasa el trabajo hasta producción? Enter si no aplica.',
    tipo: 'texto',
    porDefecto: e.ramas?.join(', ') ?? '',
    ayuda:
      'En orden, separadas por comas: la primera es donde se integra cada cambio. Las lee ai-first ramas, que el cierre de sesión\n' +
      '  usa para borrar las ramas que ya entraron. «ninguna» deja el contrato sin ramas.',
  };
}

/** Las ramas de una respuesta: separadas por comas, espacios o flechas. «ninguna» o vacía, ninguna. */
export function ramasDeRespuesta(respuesta: string | undefined): string[] | undefined {
  const texto = (respuesta ?? '').trim();
  if (texto === '' || texto.toLowerCase() === 'ninguna') return undefined;
  const ramas = [...new Set(texto.split(/[\s,>→]+/).filter((r) => r !== '' && r !== '-'))];
  return ramas.length > 0 ? ramas : undefined;
}

/** Una confirmación por cada zona que el escaneo sugirió. */
export function preguntasDeZonas(e: Escaneo): Pregunta[] {
  return e.zonas.map((z) => ({
    clave: `zona:${z.ruta}`,
    enunciado: `¿«${z.ruta}» es Zona Prohibida?`,
    tipo: 'confirmacion' as const,
    porDefecto: 'si',
    ayuda: `Sugerida porque parece ${z.razon}. El criterio es el costo de revertir un error ahí.`,
  }));
}

// ---------------------------------------------------------------------------
// Interpretar lo que se respondió
// ---------------------------------------------------------------------------

/** `si`, `s`, `yes`, `y`, `1` y `true` son sí; lo demás es no. */
export function esAfirmativo(respuesta: string): boolean {
  return ['si', 'sí', 's', 'yes', 'y', '1', 'true'].includes(respuesta.trim().toLowerCase());
}

/**
 * La respuesta a una pregunta de opción: se acepta el valor, su número en la
 * lista o el prefijo sin ambigüedad. Vacío devuelve el valor por defecto; lo
 * que no casa, también, porque una entrevista no es un examen.
 */
export function interpretarOpcion(pregunta: Pregunta, respuesta: string): string {
  const texto = respuesta.trim().toLowerCase();
  const opciones = pregunta.opciones ?? [];
  if (texto === '') return pregunta.porDefecto;

  const porNumero = Number(texto);
  if (Number.isInteger(porNumero) && porNumero >= 1 && porNumero <= opciones.length) {
    return opciones[porNumero - 1]!.valor;
  }
  const exacta = opciones.find((o) => o.valor.toLowerCase() === texto);
  if (exacta) return exacta.valor;

  const prefijos = opciones.filter((o) => o.valor.toLowerCase().startsWith(texto));
  if (prefijos.length === 1) return prefijos[0]!.valor;

  return pregunta.porDefecto;
}

/**
 * La respuesta a una selección: números o nombres separados por comas o
 * espacios, en cualquier orden. Cada uno **alterna** su casilla sobre lo
 * marcado, porque la lista se dibuja como casillas y quien quiere sumar dos
 * escribe esas dos (CHG-028). Repetido en la misma respuesta cuenta una vez. Vacío
 * deja lo marcado; «ninguna» desmarca todo. Lo que no casa se ignora.
 */
export function interpretarSeleccion(pregunta: Pregunta, respuesta: string): string {
  const texto = respuesta.trim().toLowerCase();
  if (texto === '') return pregunta.porDefecto;
  if (texto === 'ninguna' || texto === '0') return '';

  const opciones = pregunta.opciones ?? [];
  const nombradas = new Set<string>();
  for (const parte of texto.split(/[\s,]+/).filter(Boolean)) {
    const valor = interpretarOpcion({ ...pregunta, porDefecto: '' }, parte);
    if (valor !== '') nombradas.add(valor);
  }
  if (nombradas.size === 0) return pregunta.porDefecto;
  const marcadas = new Set(pregunta.porDefecto.split(',').filter(Boolean));
  for (const valor of nombradas) {
    if (marcadas.has(valor)) marcadas.delete(valor);
    else marcadas.add(valor);
  }
  // En el orden de la lista, no en el que se escribió: así la respuesta se lee igual siempre.
  return opciones.filter((o) => marcadas.has(o.valor)).map((o) => o.valor).join(',');
}

/** Lo que queda de una respuesta cruda, según el tipo de pregunta. */
function interpretarRespuesta(p: Pregunta, cruda: string): string {
  if (p.tipo === 'opcion') return interpretarOpcion(p, cruda);
  if (p.tipo === 'seleccion') return interpretarSeleccion(p, cruda);
  if (p.tipo === 'confirmacion') return cruda.trim() === '' ? p.porDefecto : esAfirmativo(cruda) ? 'si' : 'no';
  return cruda.trim() === '' ? p.porDefecto : cruda.trim();
}

export function perfilDe(respuestas: Respuestas): Perfil {
  return {
    producto: (respuestas['producto'] ?? 'saas') as Producto,
    repositorio: (respuestas['repositorio'] ?? 'unico') as Repositorio,
  };
}

// ---------------------------------------------------------------------------
// El recorrido
// ---------------------------------------------------------------------------

/** Cómo se lee una respuesta. El CLI pasa la terminal; la suite, una lista. */
export type Lector = (pregunta: Pregunta) => Promise<string>;

/**
 * Una pregunta, ya interpretada. Una selección que recibió texto se vuelve a
 * hacer con el resultado marcado, hasta que la respuesta sea Enter: así quien
 * escribe números ve qué quedó antes de confirmarlo (CHG-028). Vive acá y no en
 * el CLI para que la suite recorra la vuelta con un `Lector` de lista.
 */
async function preguntar(p: Pregunta, leer: Lector): Promise<string> {
  if (p.tipo !== 'seleccion') return interpretarRespuesta(p, await leer(p));
  let actual = p;
  for (;;) {
    const cruda = await leer(actual);
    if (cruda.trim() === '') return actual.porDefecto;
    actual = { ...actual, porDefecto: interpretarSeleccion(actual, cruda) };
  }
}

/**
 * Lo que `init` todavía no tiene decidido por bandera, y por eso se pregunta.
 * Sin alcance, la entrevista no pregunta nada de esto.
 */
export interface AlcanceEntrevista {
  /** Las skills del paquete. Ausente cuando vino `--skills`. */
  skills?: string[];
  /** Falso cuando vino `--sin-hook` o `--hook-local`. */
  hook: boolean;
  /** Falso cuando vino `--sin-ci`. */
  ci: boolean;
}

/**
 * Recorre la entrevista entera y devuelve las respuestas ya interpretadas. El
 * orden importa: la secuencia se pregunta después del producto, porque sus
 * opciones dependen de él.
 */
export async function entrevistar(escaneo: Escaneo, leer: Lector, alcance?: AlcanceEntrevista): Promise<Respuestas> {
  const respuestas: Respuestas = {};

  const responder = async (p: Pregunta) => {
    respuestas[p.clave] = await preguntar(p, leer);
  };

  for (const p of preguntasBase(escaneo)) await responder(p);
  await responder(preguntaDeSecuencia(perfilDe(respuestas).producto));
  if (alcance?.skills) await responder(preguntaDeSkills(alcance.skills, perfilDe(respuestas), escaneo.changesets !== undefined));
  if (alcance) for (const p of preguntasDePuntoDeControl(alcance)) await responder(p);
  for (const p of preguntasDeZonas(escaneo)) await responder(p);
  // Al final: es la única que no adapta ninguna skill, y así las respuestas de
  // antes no cambian de sitio para quien ya conoce la entrevista.
  await responder(preguntaDeRamas(escaneo));

  return respuestas;
}

/**
 * Lo que pregunta `ai-first skill`: sólo las claves que leen las skills que se
 * van a escribir, en el orden de la entrevista completa. `secuencia` arrastra a
 * `producto`, porque sus opciones dependen de él. El nombre y la fase no los lee
 * ninguna skill, así que nunca entran.
 */
function clavesReducidas(claves: string[]): Set<string> {
  const salida = new Set(claves);
  if (salida.has('secuencia')) salida.add('producto');
  return salida;
}

export async function entrevistarPara(escaneo: Escaneo, leer: Lector, claves: string[]): Promise<Respuestas> {
  const respuestas: Respuestas = {};
  const pedidas = clavesReducidas(claves);
  const responder = async (p: Pregunta) => {
    respuestas[p.clave] = await preguntar(p, leer);
  };
  for (const p of preguntasBase(escaneo).filter((p) => pedidas.has(p.clave))) await responder(p);
  if (pedidas.has('secuencia')) await responder(preguntaDeSecuencia(perfilDe(respuestas).producto));
  return respuestas;
}

/** Cuántas preguntas hace `entrevistarPara`, para anunciarlo antes de empezar. */
export function cuantasPreguntasPara(escaneo: Escaneo, claves: string[]): number {
  const pedidas = clavesReducidas(claves);
  return preguntasBase(escaneo).filter((p) => pedidas.has(p.clave)).length + (pedidas.has('secuencia') ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Cómo se dibuja una pregunta
// ---------------------------------------------------------------------------

/**
 * El texto de una pregunta en la terminal, sin el prompt final. Vive acá y no
 * en el CLI porque el enunciado, las opciones y el valor por defecto son la
 * pregunta: separarlos obligaría a mantener dos listas sincronizadas.
 */
export function formatearPregunta(p: Pregunta): string {
  const l: string[] = [];
  if (p.tipo === 'confirmacion') {
    l.push(`${p.enunciado} ${p.porDefecto === 'si' ? '[S/n]' : '[s/N]'}`);
  } else if (p.tipo === 'texto') {
    l.push(p.porDefecto === '' ? `${p.enunciado} [ninguno]` : `${p.enunciado} [${p.porDefecto}]`);
  } else {
    l.push(p.enunciado);
  }
  if (p.ayuda) l.push(`  ${p.ayuda}`);
  if (p.tipo === 'opcion') {
    (p.opciones ?? []).forEach((o, i) => {
      l.push(`  ${i + 1}) ${o.etiqueta}${o.valor === p.porDefecto ? '  ·  por defecto' : ''}`);
    });
  }
  if (p.tipo === 'seleccion') {
    const marcadas = p.porDefecto.split(',');
    (p.opciones ?? []).forEach((o, i) => {
      l.push(`  ${i + 1}) [${marcadas.includes(o.valor) ? 'x' : ' '}] ${o.etiqueta}`);
    });
  }
  return l.join('\n');
}

/** Cuántas preguntas tiene la entrevista completa, para anunciarlo antes de empezar. */
export function cuantasPreguntas(escaneo: Escaneo, alcance?: AlcanceEntrevista): number {
  const extra = alcance ? (alcance.skills ? 1 : 0) + preguntasDePuntoDeControl(alcance).length : 0;
  return preguntasBase(escaneo).length + 1 + extra + preguntasDeZonas(escaneo).length + 1;
}
