// `ai-first ramas`: qué ramas de trabajo ya entraron, la integración de la rama
// de la sesión y la sincronía de las ramas de promoción. docs/specs/ramas.md,
// ADR-029.
//
// Las reglas de borrado vienen del script del cierre de Currulao, probado en
// ese repo y en el de Compliance. Una rama se borra sólo si cumple todo esto:
//
//   - no es de `promocion`, no casa con `protegidas` y no es la rama por
//     defecto de `origin`;
//   - no es la rama en la que se está parado;
//   - su punta está entera en una base, así que no se pierde ningún commit;
//   - su punta no es la misma de esa base. Una rama recién creada, sin commits,
//     también «está contenida»; esta regla la deja viva hasta que tenga trabajo
//     y ese trabajo entre. Si la base avanza y la rama sigue sin commits
//     propios, se borra: no tenía nada que perder.
//
// Lo que no se puede probar se deja. Una rama que entró por un PR con squash no
// es ancestro de ninguna base y queda viva: es el lado seguro de equivocarse.
//
// Esto decide y devuelve un informe; no imprime. El CLI lo dibuja.

import { ErrorAiFirst, type Ramas } from './ai-first-md.js';
import {
  abortarMezcla,
  arbolLimpio,
  avanzarHasta,
  borrarRamaLocal,
  borrarRamaRemota,
  cambiarDeRama,
  commitsQueFaltan,
  empujar,
  esAncestro,
  mezclarSinAvance,
  punta,
  ramaActual,
  ramaPorDefectoRemota,
  ramasLocales,
  ramasRemotasConocidas,
  REMOTO,
  tieneRemoto,
  traerDelRemoto,
} from './git.js';
import { coincideNombre } from './glob.js';

export type Modo = 'reporte' | 'limpiar' | 'integrar';

/** Una rama que ya entró: borrada con `--limpiar`, o que se borraría sin él. */
export interface RamaIntegrada {
  rama: string;
  donde: 'local' | 'origin';
  /** La base que la contiene, con su remoto: `origin/dev`. */
  base: string;
}

export interface RamaQueFallo extends Omit<RamaIntegrada, 'base'> {
  error: string;
}

/** Un par de ramas consecutivas de `promocion`: la de abajo debería contener a la de arriba. */
export interface Par {
  abajo: string;
  arriba: string;
  /** Commits de `arriba` que `abajo` no tiene. Más de cero es desfase. */
  faltan: number;
  /** Commits de `abajo` que `arriba` todavía no tiene: lo pendiente de promover, que es lo normal. */
  porPromover: number;
  /** La rama que no existe, si alguna de las dos no existe. Entonces no se mide. */
  ausente?: string;
}

export interface Integracion {
  rama: string;
  destino: string;
  /** El merge quedó hecho, y empujado si hay remoto. */
  integrada: boolean;
  borradaLocal: boolean;
  borradaRemota: boolean;
  /** Por qué se detuvo, si se detuvo. */
  error?: string;
}

export interface InformeRamas {
  modo: Modo;
  promocion: string[];
  remoto: boolean;
  /** Lo que no impide seguir pero conviene saber: el `fetch` que no salió. */
  avisos: string[];
  /** En reporte, las que se borrarían; en limpieza, las que se borraron. */
  integradas: RamaIntegrada[];
  /** Las que `--limpiar` no pudo borrar. */
  fallidas: RamaQueFallo[];
  /** Las ramas de trabajo locales que no entraron todavía. */
  vivas: string[];
  sincronia: Par[];
  integracion?: Integracion;
}

export interface OpcionesRamas {
  limpiar?: boolean;
  /** La rama a integrar en la primera de `promocion`. */
  integrar?: string;
}

/** Lo que el repo sabe hoy de sus ramas, leído de una vez. */
interface Vista {
  remoto: boolean;
  locales: string[];
  remotas: string[];
  actual: string | undefined;
  esProtegida: (rama: string) => boolean;
  /** La referencia con la que se compara una base: `origin/dev`, o `dev` sin remoto. */
  ref: (rama: string) => string;
  bases: string[];
}

function mirar(raiz: string, ramas: Ramas): Vista {
  const remoto = tieneRemoto(raiz);
  const locales = ramasLocales(raiz);
  const remotas = remoto ? ramasRemotasConocidas(raiz) : [];
  const porDefecto = remoto ? ramaPorDefectoRemota(raiz) : undefined;
  const esDePatron = (n: string) => ramas.protegidas.some((p) => coincideNombre(p, n));
  const esProtegida = (n: string) => ramas.promocion.includes(n) || esDePatron(n) || n === porDefecto;
  const ref = (n: string) => (remoto ? `${REMOTO}/${n}` : n);
  // Las bases salen de donde se publica: con remoto, de `origin`, porque lo que
  // sólo está en un `dev` local todavía no entró para nadie más.
  const conocidas = remoto ? remotas : locales;
  const nombres = [...ramas.promocion, ...conocidas.filter((n) => esDePatron(n) && !ramas.promocion.includes(n))];
  const bases = nombres.map(ref).filter((b) => punta(raiz, b) !== undefined);
  return { remoto, locales, remotas, actual: ramaActual(raiz), esProtegida, ref, bases };
}

/** La base que contiene la punta de `ref`, sin ser esa misma punta; o nada. */
function baseQueContiene(raiz: string, vista: Vista, ref: string): string | undefined {
  const p = punta(raiz, ref);
  if (!p) return undefined;
  for (const base of vista.bases) {
    if (p === punta(raiz, base)) continue;
    if (esAncestro(raiz, ref, base)) return base;
  }
  return undefined;
}

export function revisarRamas(raiz: string, ramas: Ramas, opciones: OpcionesRamas = {}): InformeRamas {
  const modo: Modo = opciones.integrar !== undefined ? 'integrar' : opciones.limpiar ? 'limpiar' : 'reporte';
  const avisos: string[] = [];
  if (tieneRemoto(raiz) && !traerDelRemoto(raiz)) {
    avisos.push(`no se pudo traer ${REMOTO}: se decidió con lo que el repo ya sabía de él.`);
  }

  // La integración va primero, para que el reporte que sigue sea el de después.
  const integracion = opciones.integrar !== undefined ? integrar(raiz, ramas, opciones.integrar) : undefined;

  const vista = mirar(raiz, ramas);
  const integradas: RamaIntegrada[] = [];
  const fallidas: RamaQueFallo[] = [];
  const vivas: string[] = [];
  const borrar = modo === 'limpiar';

  for (const rama of vista.locales) {
    if (vista.esProtegida(rama) || rama === vista.actual) continue;
    const base = baseQueContiene(raiz, vista, `refs/heads/${rama}`);
    if (!base) {
      vivas.push(rama);
      continue;
    }
    const error = borrar ? borrarRamaLocal(raiz, rama, true) : undefined;
    if (error) fallidas.push({ rama, donde: 'local', error });
    else integradas.push({ rama, donde: 'local', base });
  }

  for (const rama of vista.remotas) {
    if (vista.esProtegida(rama) || rama === vista.actual) continue;
    const base = baseQueContiene(raiz, vista, `refs/remotes/${REMOTO}/${rama}`);
    if (!base) continue;
    const error = borrar ? borrarRamaRemota(raiz, rama) : undefined;
    if (error) fallidas.push({ rama, donde: 'origin', error });
    else integradas.push({ rama, donde: 'origin', base });
  }

  const informe: InformeRamas = {
    modo,
    promocion: ramas.promocion,
    remoto: vista.remoto,
    avisos,
    integradas,
    fallidas,
    vivas,
    sincronia: sincronia(raiz, ramas.promocion, vista),
  };
  if (integracion) informe.integracion = integracion;
  return informe;
}

/**
 * De abajo arriba: `dev` debería tener todo lo de `qa`, y `qa` todo lo de
 * `prod`. Sólo se mide; avanzar una rama de promoción es decisión humana.
 */
function sincronia(raiz: string, promocion: string[], vista: Vista): Par[] {
  const pares: Par[] = [];
  for (let i = 0; i + 1 < promocion.length; i++) {
    const abajo = promocion[i]!;
    const arriba = promocion[i + 1]!;
    const ausente = [abajo, arriba].find((r) => punta(raiz, vista.ref(r)) === undefined);
    if (ausente) {
      pares.push({ abajo, arriba, faltan: 0, porPromover: 0, ausente });
      continue;
    }
    pares.push({
      abajo,
      arriba,
      faltan: commitsQueFaltan(raiz, vista.ref(arriba), vista.ref(abajo)),
      porPromover: commitsQueFaltan(raiz, vista.ref(abajo), vista.ref(arriba)),
    });
  }
  return pares;
}

/**
 * Integra `rama` en la primera de `promocion` y la borra. Se detiene en el
 * primer paso que falla y dice cuál; un conflicto no se resuelve, se aborta.
 */
function integrar(raiz: string, ramas: Ramas, rama: string): Integracion {
  const destino = ramas.promocion[0]!;
  const vista = mirar(raiz, ramas);
  if (!vista.locales.includes(rama)) throw new ErrorAiFirst(`no hay una rama local «${rama}» que integrar.`);
  if (vista.esProtegida(rama)) throw new ErrorAiFirst(`«${rama}» es una rama protegida: no se integra ni se borra.`);

  const salida: Integracion = { rama, destino, integrada: false, borradaLocal: false, borradaRemota: false };
  const detener = (error: string) => ({ ...salida, error });

  if (!arbolLimpio(raiz)) {
    return detener('el árbol de trabajo tiene cambios sin commit. Haz el commit o guárdalos antes de integrar.');
  }

  let error = cambiarDeRama(raiz, destino);
  if (error) return detener(`no se pudo cambiar a ${destino}: ${error}`);

  const remota = vista.ref(destino);
  if (vista.remoto && punta(raiz, remota) !== undefined) {
    error = avanzarHasta(raiz, remota);
    if (error) {
      cambiarDeRama(raiz, rama);
      return detener(`${destino} local se separó de ${remota} y no avanza sin merge. Alinéalas a mano y vuelve a integrar.`);
    }
  }

  error = mezclarSinAvance(raiz, rama);
  if (error) {
    abortarMezcla(raiz);
    cambiarDeRama(raiz, rama);
    return detener(`el merge en ${destino} tiene conflictos. Se abortó; resuélvelo y vuelve a integrar.`);
  }

  if (vista.remoto) {
    error = empujar(raiz, destino);
    if (error) return detener(`el merge quedó en ${destino} local, pero no se pudo empujar: ${error}`);
  }
  salida.integrada = true;

  error = borrarRamaLocal(raiz, rama, false);
  if (error) return detener(`quedó integrada, pero no se pudo borrar en local: ${error}`);
  salida.borradaLocal = true;

  if (vista.remotas.includes(rama)) {
    error = borrarRamaRemota(raiz, rama);
    if (error) return detener(`quedó integrada y borrada en local, pero no en ${REMOTO}: ${error}`);
    salida.borradaRemota = true;
  }
  return salida;
}

/** 1 si algo de lo pedido no se pudo hacer. La sincronía no cuenta: se reporta. */
export function codigoDeRamas(informe: InformeRamas): number {
  return informe.integracion?.error !== undefined || informe.fallidas.length > 0 ? 1 : 0;
}

// ---------------------------------------------------------------------------
// Cómo se lee
// ---------------------------------------------------------------------------

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

export function lineaDeSincronia(par: Par): string {
  if (par.ausente) return `? ${par.ausente} no existe; ${par.abajo} y ${par.arriba} no se comparan`;
  if (par.faltan > 0) {
    // El verbo y el pronombre concuerdan con el número, no sólo el sustantivo:
    // con un hotfix suelto en prod, el caso más común, es «le falta 1 commit».
    const [falta, traer] = par.faltan === 1 ? ['falta', 'tráelo'] : ['faltan', 'tráelos'];
    return `⚠ a ${par.abajo} le ${falta} ${plural(par.faltan, 'commit', 'commits')} de ${par.arriba}: ${traer} a ${par.abajo} con un merge de ${par.arriba}`;
  }
  if (par.porPromover > 0) return `· ${par.abajo} tiene ${plural(par.porPromover, 'commit', 'commits')} por promover a ${par.arriba}`;
  return `✓ ${par.abajo} y ${par.arriba} alineadas`;
}

export function reporteDeRamas(informe: InformeRamas, proyecto: string): string {
  const l: string[] = [`ai-first ramas — ${proyecto}`, '', `  Promoción: ${informe.promocion.join(' → ')}`, ''];

  const i = informe.integracion;
  if (i) {
    l.push('Integración');
    if (!i.error) {
      l.push(`  ✓ ${i.rama} → ${i.destino}, borrada en local${i.borradaRemota ? ` y en ${REMOTO}` : ''}`);
    } else {
      l.push(`  ✗ ${i.rama} ${i.integrada ? `entró a ${i.destino}` : 'sigue viva'}: ${i.error}`);
    }
    l.push('');
  }

  l.push(informe.modo === 'reporte' ? 'Ramas que ya entraron (se borran con --limpiar)' : 'Ramas que ya entraron');
  if (informe.integradas.length === 0 && informe.fallidas.length === 0) l.push('  Sin ramas para limpiar.');
  const verbo = informe.modo === 'limpiar' ? 'borrada' : 'entró   ';
  for (const r of informe.integradas) l.push(`  ${verbo} ${r.donde.padEnd(6)} ${r.rama}  (en ${r.base})`);
  for (const r of informe.fallidas) l.push(`  ✗ ${r.donde.padEnd(6)} ${r.rama}: ${r.error}`);
  if (informe.vivas.length > 0) l.push(`  Siguen vivas, sin integrar: ${informe.vivas.join(', ')}`);
  l.push('');

  if (informe.sincronia.length > 0) {
    l.push('Sincronía');
    for (const par of informe.sincronia) l.push(`  ${lineaDeSincronia(par)}`);
    l.push('');
  }

  if (!informe.remoto) l.push(`  Sin remoto «${REMOTO}»: las bases son las ramas locales y no se borra nada remoto.`, '');
  for (const a of informe.avisos) l.push(`  Aviso: ${a}`, '');
  return l.join('\n');
}

export function reporteDeRamasJson(informe: InformeRamas): string {
  return JSON.stringify(informe, null, 2);
}
