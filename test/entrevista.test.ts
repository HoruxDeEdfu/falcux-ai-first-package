import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bloqueDeSkill, clavesQueLeen, ENCABEZADO_ADAPTACION } from '../src/adaptacion.js';
import {
  artefactosDelPerfil,
  cuantasPreguntas,
  preguntaDeRamas,
  ramasDeRespuesta,
  cuantasPreguntasPara,
  entrevistar,
  entrevistarPara,
  esAfirmativo,
  formatearPregunta,
  interpretarOpcion,
  interpretarSeleccion,
  perfilDe,
  preguntaDeSecuencia,
  preguntaDeSkills,
  preguntasBase,
  secuenciasDe,
  skillsDelPerfil,
  SKILLS_BASE,
  SKILLS_FIJAS,
  type AlcanceEntrevista,
  type Pregunta,
  type Respuestas,
} from '../src/entrevista.js';
import { MARCA_FIN, MARCA_INICIO, ponerBloqueMarcado, type Escaneo } from '../src/init.js';

/** Un escaneo mínimo, como el que devuelve `escanear` sobre un repo pelado. */
function escaneo(extra: Partial<Escaneo> = {}): Escaneo {
  return {
    proyecto: 'mi-app',
    zonas: [{ ruta: '.env*', razon: 'credenciales' }],
    superficies: [],
    artefactos: {},
    rutaAdr: 'docs/ADR.md',
    adrExiste: false,
    ...extra,
  };
}

/** Un lector que responde de la lista, en orden. Enter es cadena vacía. */
function lectorDeLista(respuestas: string[]) {
  let i = 0;
  return async () => respuestas[i++] ?? '';
}

test('una opción se acepta por valor, por número o por prefijo sin ambigüedad', () => {
  const pregunta: Pregunta = {
    clave: 'producto',
    enunciado: '¿Qué clase de producto es?',
    tipo: 'opcion',
    opciones: [
      { valor: 'saas', etiqueta: 'SaaS' },
      { valor: 'landing', etiqueta: 'Landing' },
      { valor: 'api', etiqueta: 'API' },
    ],
    porDefecto: 'saas',
  };

  assert.equal(interpretarOpcion(pregunta, 'landing'), 'landing');
  assert.equal(interpretarOpcion(pregunta, '2'), 'landing');
  assert.equal(interpretarOpcion(pregunta, 'lan'), 'landing');
  assert.equal(interpretarOpcion(pregunta, 'LANDING'), 'landing');

  // Enter, fuera de rango y lo que no casa caen al valor por defecto: una
  // entrevista no es un examen, y repreguntar por un dedazo cansa más que ayuda.
  assert.equal(interpretarOpcion(pregunta, ''), 'saas');
  assert.equal(interpretarOpcion(pregunta, '9'), 'saas');
  assert.equal(interpretarOpcion(pregunta, 'qué'), 'saas');
});

test('la confirmación acepta las formas usuales de decir que sí', () => {
  for (const si of ['si', 'sí', 'S', 'yes', 'y', '1', 'true']) assert.ok(esAfirmativo(si), si);
  for (const no of ['no', 'n', '', 'nope', '0']) assert.ok(!esAfirmativo(no), no);
});

test('la entrevista recorre todas las preguntas y deja las respuestas interpretadas', async () => {
  const e = escaneo();
  const total = cuantasPreguntas(e);
  assert.equal(total, preguntasBase(e).length + 1 + 1 + 1, 'las base, la secuencia, una zona y las ramas');

  const respuestas = await entrevistar(
    e,
    lectorDeLista([
      'tienda', // proyecto
      '2', // fase: mvp
      'landing', // producto
      '1', // repositorio: unico
      'npm test', // verificacion
      '', // typecheck: ninguno
      'npm run lint', // lint
      'no', // agentes
      'package.json', // manifiesto
      'contenido', // secuencia
      'no', // .env* no es zona
      'dev, qa, prod', // ramas
    ]),
  );
  assert.equal(respuestas['ramas'], 'dev, qa, prod');

  assert.equal(respuestas['proyecto'], 'tienda');
  assert.equal(respuestas['fase'], 'mvp');
  assert.equal(respuestas['typecheck'], '', 'una respuesta vacía es información: no hay comando de tipos');
  assert.equal(respuestas['lint'], 'npm run lint');
  assert.equal(respuestas['secuencia'], 'contenido');
  assert.equal(respuestas['zona:.env*'], 'no');
  assert.deepEqual(perfilDe(respuestas), { producto: 'landing', repositorio: 'unico' });
});

test('Enter en todo deja los valores por defecto, que salen del escaneo', async () => {
  const e = escaneo({ verificacion: 'pnpm test', manifiesto: 'package.json' });
  const respuestas = await entrevistar(e, async () => '');

  assert.equal(respuestas['proyecto'], 'mi-app');
  assert.equal(respuestas['fase'], 'exploracion');
  assert.equal(respuestas['verificacion'], 'pnpm test', 'lo deducido es el valor por defecto');
  assert.equal(respuestas['zona:.env*'], 'si', 'una zona sugerida se confirma con Enter');
});

test('las secuencias que se ofrecen dependen del producto', () => {
  assert.ok(secuenciasDe('landing').some((s) => s.valor === 'contenido'));
  assert.ok(!secuenciasDe('landing').some((s) => s.valor === 'contrato-cli'));
  assert.ok(secuenciasDe('cli').every((s) => s.productos.includes('cli')));

  // La pregunta siempre tiene opciones y un valor por defecto entre ellas.
  for (const producto of ['saas', 'landing', 'api', 'cli', 'movil'] as const) {
    const p = preguntaDeSecuencia(producto);
    assert.ok((p.opciones ?? []).length > 0, producto);
    assert.ok((p.opciones ?? []).some((o) => o.valor === p.porDefecto), producto);
  }
});

test('el perfil decide qué skills se instalan y qué artefactos pide el arranque', () => {
  const saas = skillsDelPerfil({ producto: 'saas', repositorio: 'unico' });
  const api = skillsDelPerfil({ producto: 'api', repositorio: 'unico' });

  for (const base of SKILLS_BASE) {
    assert.ok(saas.includes(base), base);
    assert.ok(api.includes(base), base);
  }
  assert.ok(saas.includes('ux-writer'), 'un SaaS tiene interfaz');
  assert.ok(!api.includes('ux-writer'), 'una API no, y una skill que no aplica es presupuesto de carga gastado');

  const destinos = (p: Parameters<typeof artefactosDelPerfil>[0]) => artefactosDelPerfil(p).map((a) => a.destino);
  assert.ok(destinos({ producto: 'saas', repositorio: 'unico' }).includes('docs/GUIA_DISENO.md'));
  assert.ok(!destinos({ producto: 'cli', repositorio: 'unico' }).includes('docs/GUIA_DISENO.md'));
  assert.ok(destinos({ producto: 'landing', repositorio: 'unico' }).includes('docs/specs/sitio.md'), 'una landing no tiene módulos');
});

test('el bloque de una skill sólo dice lo que la entrevista respondió', () => {
  const respuestas: Respuestas = {
    producto: 'api',
    repositorio: 'unico',
    verificacion: 'pnpm test',
    typecheck: '',
    lint: '',
    secuencia: 'contrato-cli',
    agentes: 'no',
    manifiesto: 'Cargo.toml',
  };

  const features = bloqueDeSkill('protocolo-features', respuestas, escaneo());
  assert.ok(features?.includes('pnpm test'));
  assert.ok(features?.includes('no declara un comando de tipos'), 'el hueco se dice, no se inventa');
  assert.ok(features?.includes('secuencial'));
  assert.ok(features?.includes('Sin interfaz'), 'una API no recorre los pasos de UX');

  assert.ok(bloqueDeSkill('version-bump', respuestas, escaneo())?.includes('Cargo.toml'));

  // Una skill de interfaz en un proyecto sin interfaz no recibe adaptación.
  assert.equal(bloqueDeSkill('ux-writer', respuestas, escaneo()), undefined);
  // Y una skill que la entrevista no cubre, tampoco.
  assert.equal(bloqueDeSkill('i18n', respuestas, escaneo()), undefined);
});

test('el bloque entra bajo su encabezado y luego se reemplaza sin tocar el resto', () => {
  const skill = `---\nname: test-fix\n---\n\n## Cuándo activar\n\nTexto.\n\n${ENCABEZADO_ADAPTACION}\n\n1. Los comandos.\n\nSkills relacionadas: otra.\n`;

  const primera = ponerBloqueMarcado(skill, 'BLOQUE UNO', { archivo: 'SKILL.md', trasEncabezado: ENCABEZADO_ADAPTACION });
  assert.ok(primera.includes(`${ENCABEZADO_ADAPTACION}\n\n${MARCA_INICIO}\nBLOQUE UNO\n${MARCA_FIN}`), 'entra bajo su encabezado');
  assert.ok(primera.includes('1. Los comandos.'), 'lo que ya decía la sección sigue ahí');
  assert.ok(primera.includes('Skills relacionadas: otra.'));

  const segunda = ponerBloqueMarcado(primera, 'BLOQUE DOS', { archivo: 'SKILL.md', trasEncabezado: ENCABEZADO_ADAPTACION });
  assert.ok(segunda.includes('BLOQUE DOS'));
  assert.ok(!segunda.includes('BLOQUE UNO'));
  assert.equal(segunda.split(MARCA_INICIO).length, 2, 'un solo bloque, no uno por corrida');
  assert.ok(segunda.includes('1. Los comandos.'), 'fuera de las marcas no cambia una letra');

  // Sin el encabezado, al final; con una marca huérfana, no se escribe nada.
  assert.ok(ponerBloqueMarcado('Sólo texto.\n', 'X', { archivo: 'SKILL.md', trasEncabezado: '## No está' }).endsWith(`${MARCA_FIN}\n`));
  assert.throws(() => ponerBloqueMarcado(`a\n${MARCA_INICIO}\nb\n`, 'X', { archivo: 'SKILL.md' }), /sin su pareja/);
});

test('cada pregunta se dibuja con su valor por defecto a la vista', () => {
  const [proyecto, fase] = preguntasBase(escaneo());
  assert.ok(formatearPregunta(proyecto!).includes('[mi-app]'));

  const dibujada = formatearPregunta(fase!);
  assert.ok(dibujada.includes('1) '), 'las opciones van numeradas, que es como se contestan');
  assert.ok(dibujada.includes('por defecto'));
});

// ---------------------------------------------------------------------------
// Qué se instala: las skills, el hook y el CI (CHG-020, ADR-025)
// ---------------------------------------------------------------------------

const DISPONIBLES = [
  'i18n', 'information-architecture', 'protocolo-arranque', 'protocolo-cambios', 'protocolo-cierre',
  'protocolo-features', 'protocolo-ux', 'test-fix', 'ux-audit', 'ux-writer', 'version-bump',
];
const ALCANCE: AlcanceEntrevista = { skills: DISPONIBLES, hook: true, ci: true };

test('los protocolos no se ofrecen para desmarcar; el perfil marca las demás', () => {
  const pregunta = preguntaDeSkills(DISPONIBLES, { producto: 'cli', repositorio: 'unico' });
  const ofrecidas = (pregunta.opciones ?? []).map((o) => o.valor);

  for (const fija of SKILLS_FIJAS) assert.ok(!ofrecidas.includes(fija), `${fija} no se ofrece`);
  for (const fija of SKILLS_FIJAS) assert.ok(pregunta.ayuda?.includes(fija), `la ayuda dice que ${fija} va siempre`);
  assert.equal(pregunta.porDefecto, 'version-bump,test-fix,protocolo-arranque', 'sin interfaz, nada de UX');

  const dibujada = formatearPregunta(pregunta);
  assert.match(dibujada, /\d\) \[x\] test-fix — /, 'lo marcado se ve marcado, con su etiqueta');
  assert.match(dibujada, /\d\) \[ \] ux-writer — /);
});

test('una selección alterna casillas sobre lo marcado, y Enter lo deja: CHG-028', () => {
  const pregunta = preguntaDeSkills(DISPONIBLES, { producto: 'cli', repositorio: 'unico' });
  const numero = (n: string) => String((pregunta.opciones ?? []).findIndex((o) => o.valor === n) + 1);
  assert.equal(pregunta.porDefecto, 'version-bump,test-fix,protocolo-arranque');

  assert.equal(interpretarSeleccion(pregunta, ''), pregunta.porDefecto);
  assert.equal(interpretarSeleccion(pregunta, 'ninguna'), '');
  // Sumar dos sin marcar no borra las marcadas: el caso de atc-platform-sign-web.
  assert.equal(
    interpretarSeleccion(pregunta, `${numero('ux-writer')}, i18n`),
    'i18n,protocolo-arranque,test-fix,ux-writer,version-bump',
    'suma, en el orden de la lista',
  );
  assert.equal(interpretarSeleccion(pregunta, 'test-fix'), 'protocolo-arranque,version-bump', 'una marcada se desmarca');
  assert.equal(interpretarSeleccion(pregunta, `test-fix ${numero('test-fix')}`), 'protocolo-arranque,version-bump', 'repetida cuenta una vez');
  // «ux» casa con dos: se ignora, como el número fuera de rango.
  assert.equal(interpretarSeleccion(pregunta, 'ux 99 i18n'), 'i18n,protocolo-arranque,test-fix,version-bump');
  assert.equal(interpretarSeleccion(pregunta, 'qué'), pregunta.porDefecto, 'si no casa nada, la selección no cambia');
});

test('una selección con texto se vuelve a preguntar con el resultado, hasta Enter: CHG-028', async () => {
  const vistas: string[] = [];
  const respuestasDeSkills = ['i18n', 'ninguna', 'test-fix', ''];
  const respuestas = await entrevistar(escaneo(), async (p) => {
    if (p.clave !== 'skills') return p.clave === 'producto' ? 'cli' : '';
    vistas.push(p.porDefecto);
    return respuestasDeSkills.shift()!;
  }, ALCANCE);

  assert.deepEqual(vistas, [
    'version-bump,test-fix,protocolo-arranque',
    'i18n,protocolo-arranque,test-fix,version-bump',
    '',
    'test-fix',
  ], 'cada vuelta muestra lo que quedó; «ninguna» desmarca y vuelve a mostrar');
  assert.equal(respuestas['skills'], 'test-fix');
  assert.match(preguntaDeSkills(DISPONIBLES, perfilDe(respuestas)).ayuda ?? '', /marca o desmarca.*Enter confirma/);
});

test('se ofrece un solo versionador: changeset-review con Changesets, version-bump sin ellos: CHG-028', () => {
  const todas = [...DISPONIBLES, 'changeset-review'];
  const perfil = { producto: 'saas', repositorio: 'unico' } as const;
  const ofrecidas = (changesets: boolean) => (preguntaDeSkills(todas, perfil, changesets).opciones ?? []).map((o) => o.valor);

  assert.ok(ofrecidas(false).includes('version-bump') && !ofrecidas(false).includes('changeset-review'));
  assert.ok(ofrecidas(true).includes('changeset-review') && !ofrecidas(true).includes('version-bump'));
});

test('con alcance, Enter en todo da lo mismo que el perfil daba antes', async () => {
  const e = escaneo();
  assert.equal(cuantasPreguntas(e, ALCANCE), cuantasPreguntas(e) + 3, 'skills, hook y CI');

  const respuestas = await entrevistar(e, async () => '', ALCANCE);
  const perfil = perfilDe(respuestas);
  const antes = [...skillsDelPerfil(perfil), 'protocolo-arranque'].filter((n) => !SKILLS_FIJAS.includes(n));
  assert.deepEqual(respuestas['skills']!.split(',').sort(), antes.sort());
  assert.equal(respuestas['hook'], 'si');
  assert.equal(respuestas['ci'], 'si');
});

test('lo que vino decidido por bandera no se pregunta', async () => {
  const claves: string[] = [];
  await entrevistar(escaneo(), async (p) => { claves.push(p.clave); return ''; }, { hook: false, ci: true });
  assert.ok(!claves.includes('skills'), 'con --skills no se ofrecen');
  assert.ok(!claves.includes('hook'), 'con --sin-hook o --hook-local no se pregunta');
  assert.ok(claves.includes('ci'));

  const sinAlcance: string[] = [];
  await entrevistar(escaneo(), async (p) => { sinAlcance.push(p.clave); return ''; });
  assert.ok(!sinAlcance.some((c) => ['skills', 'hook', 'ci'].includes(c)), 'sin alcance, la entrevista de antes');
});

test('una respuesta ausente se calla; sólo la vacía se escribe como «no hay»: CHG-026', () => {
  const vacia = bloqueDeSkill('test-fix', { verificacion: 'pnpm test', typecheck: '', lint: '', agentes: 'no' }, escaneo());
  assert.match(vacia ?? '', /no declara un comando de tipos/);

  // Lo que reconstruye init de un AI-FIRST.md de la 0.6.x: sin typecheck, lint ni agentes.
  const ausente = bloqueDeSkill('test-fix', { verificacion: 'pnpm test' }, escaneo());
  assert.match(ausente ?? '', /pnpm test/);
  assert.doesNotMatch(ausente ?? '', /no declara|Delegación/);

  const cierre = bloqueDeSkill('protocolo-cierre', { verificacion: 'pnpm test' }, escaneo());
  assert.doesNotMatch(cierre ?? '', /Este proyecto no versiona/, 'sin manifiesto guardado no se sabe si versiona');
  assert.match(bloqueDeSkill('protocolo-cierre', { manifiesto: '' }, escaneo()) ?? '', /Este proyecto no versiona/);
});

test('sin perfil respondido, lo que depende del perfil no se adapta: no se inventa saas', () => {
  assert.equal(bloqueDeSkill('protocolo-features', { verificacion: 'pnpm test' }, escaneo()), undefined);
  assert.equal(bloqueDeSkill('protocolo-cambios', { verificacion: 'pnpm test' }, escaneo()), undefined);
  assert.ok(bloqueDeSkill('test-fix', { verificacion: 'pnpm test' }, escaneo()), 'test-fix no lee el perfil');
});

test('la entrevista reducida pregunta sólo lo que leen las skills, y la secuencia arrastra al producto', async () => {
  assert.deepEqual(clavesQueLeen(['version-bump', 'i18n']), ['manifiesto'], 'una skill sin adaptación no pide nada');
  const claves = clavesQueLeen(['protocolo-features']);
  assert.ok(claves.includes('secuencia') && !claves.includes('repositorio'));

  const preguntadas: string[] = [];
  const r = await entrevistarPara(escaneo({ verificacion: 'npm test' }), async (p) => {
    preguntadas.push(p.clave);
    return p.clave === 'producto' ? 'cli' : '';
  }, ['secuencia', 'verificacion']);
  assert.deepEqual(preguntadas, ['producto', 'verificacion', 'secuencia'], 'en el orden de la entrevista completa');
  assert.deepEqual(r, { producto: 'cli', verificacion: 'npm test', secuencia: 'contrato-cli' });
  assert.equal(cuantasPreguntasPara(escaneo(), ['secuencia', 'verificacion']), 3);
  assert.equal(cuantasPreguntasPara(escaneo(), []), 0);
});

test('la pregunta de ramas propone las que el repo conoce y la respuesta se lee en orden', () => {
  assert.equal(preguntaDeRamas(escaneo({ ramas: ['develop', 'qa', 'main'] })).porDefecto, 'develop, qa, main');
  assert.equal(preguntaDeRamas(escaneo()).porDefecto, '', 'sin ramas conocidas no se inventa ninguna');
  assert.deepEqual(ramasDeRespuesta('dev, qa, prod'), ['dev', 'qa', 'prod']);
  assert.deepEqual(ramasDeRespuesta('dev → qa → prod'), ['dev', 'qa', 'prod']);
  assert.deepEqual(ramasDeRespuesta('dev qa dev'), ['dev', 'qa']);
  assert.equal(ramasDeRespuesta('ninguna'), undefined);
  assert.equal(ramasDeRespuesta(''), undefined);
});
