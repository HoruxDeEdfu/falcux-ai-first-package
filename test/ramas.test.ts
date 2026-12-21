// `ai-first ramas`, sobre repos desechables con un remoto `--bare` en una
// carpeta temporal: el push y el borrado remoto son de verdad, sin red y sin
// mocks. docs/specs/ramas.md, criterios 1 a 8.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import type { Ramas } from '../src/ai-first-md.js';
import { codigoDeRamas, lineaDeSincronia, reporteDeRamas, revisarRamas } from '../src/ramas.js';
import { aiFirstMd, crearRepo, type Repo } from './ayuda.js';

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const RAMAS: Ramas = { promocion: ['dev', 'qa', 'prod'], protegidas: ['dev-sprint-*'] };

interface RepoConRemoto extends Repo {
  /** Las ramas que tiene el remoto, leídas de él y no de la copia local. */
  enRemoto(): string[];
}

/**
 * Un repo con `origin` y las tres ramas de promoción en el mismo commit, más
 * `main` como rama por defecto del remoto. Queda parado en `dev`.
 */
function crearConRemoto(): RepoConRemoto {
  const repo = crearRepo();
  const remoto = mkdtempSync(join(tmpdir(), 'ai-first-remoto-'));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remoto]);
  repo.git('remote', 'add', 'origin', remoto);
  repo.escribir('a.txt', 'a\n');
  repo.commit('inicio');
  repo.git('push', '-q', 'origin', 'main');
  for (const r of ['dev', 'qa', 'prod']) {
    repo.git('branch', r);
    repo.git('push', '-q', 'origin', r);
  }
  repo.git('remote', 'set-head', 'origin', 'main');
  repo.git('switch', '-q', 'dev');
  return {
    ...repo,
    enRemoto() {
      return execFileSync('git', ['for-each-ref', '--format=%(refname:short)', 'refs/heads'], { cwd: remoto, encoding: 'utf8' })
        .split('\n')
        .filter(Boolean);
    },
    limpiar() {
      repo.limpiar();
      rmSync(remoto, { recursive: true, force: true });
    },
  };
}

function conRemoto(fn: (repo: RepoConRemoto) => void) {
  const repo = crearConRemoto();
  try {
    fn(repo);
  } finally {
    repo.limpiar();
  }
}

/** Una rama de trabajo que sale de `desde`, con un commit propio, empujada. Vuelve a `dev`. */
function ramaDeTrabajo(repo: Repo, nombre: string, archivo = `${nombre.replace(/\W/g, '-')}.txt`, desde = 'dev') {
  repo.git('switch', '-q', '-c', nombre, desde);
  repo.escribir(archivo, `${nombre}\n`);
  repo.commit(nombre);
  repo.git('push', '-q', 'origin', nombre);
  repo.git('switch', '-q', 'dev');
}

/** Integra `rama` en `base` con merge y empuja la base. Vuelve a `dev`. */
function integrarA(repo: Repo, rama: string, base: string) {
  repo.git('switch', '-q', base);
  repo.git('merge', '-q', '--no-ff', '--no-edit', rama);
  repo.git('push', '-q', 'origin', base);
  repo.git('switch', '-q', 'dev');
}

function locales(repo: Repo): string[] {
  return repo.git('for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n').filter(Boolean);
}

test('una rama integrada en dev se reporta sin borrarse, y --limpiar la borra en local y en origin: criterio 1', () => {
  conRemoto((repo) => {
    ramaDeTrabajo(repo, 'change/CHG-001');
    integrarA(repo, 'change/CHG-001', 'dev');

    const reporte = revisarRamas(repo.raiz, RAMAS);
    assert.deepEqual(
      reporte.integradas.map((r) => `${r.donde} ${r.rama} ${r.base}`).sort(),
      ['local change/CHG-001 origin/dev', 'origin change/CHG-001 origin/dev'],
    );
    assert.ok(locales(repo).includes('change/CHG-001'), 'sin banderas no se borra nada');
    assert.ok(repo.enRemoto().includes('change/CHG-001'));

    const limpieza = revisarRamas(repo.raiz, RAMAS, { limpiar: true });
    assert.equal(limpieza.integradas.length, 2);
    assert.equal(codigoDeRamas(limpieza), 0);
    assert.ok(!locales(repo).includes('change/CHG-001'));
    assert.ok(!repo.enRemoto().includes('change/CHG-001'));
  });
});

test('no se borra lo que no entró, la rama actual, una recién creada ni ninguna protegida: criterio 2', () => {
  conRemoto((repo) => {
    ramaDeTrabajo(repo, 'feat/sin-integrar');
    ramaDeTrabajo(repo, 'change/actual');
    integrarA(repo, 'change/actual', 'dev');
    ramaDeTrabajo(repo, 'dev-sprint-1');
    integrarA(repo, 'dev-sprint-1', 'dev');
    // `main` es la rama por defecto de origin y quedó atrás de dev: está
    // contenida, y aun así no se toca.
    repo.git('branch', 'nueva', 'dev');
    repo.git('switch', '-q', 'change/actual');

    const informe = revisarRamas(repo.raiz, RAMAS, { limpiar: true });

    assert.deepEqual(informe.integradas, [], 'nada que cumpla las cuatro reglas');
    assert.deepEqual(informe.vivas.sort(), ['feat/sin-integrar', 'nueva']);
    for (const r of ['feat/sin-integrar', 'change/actual', 'nueva', 'dev', 'qa', 'prod', 'main', 'dev-sprint-1']) {
      assert.ok(locales(repo).includes(r), `${r} sigue en local`);
    }
    for (const r of ['feat/sin-integrar', 'change/actual', 'dev', 'qa', 'prod', 'main', 'dev-sprint-1']) {
      assert.ok(repo.enRemoto().includes(r), `${r} sigue en origin`);
    }
  });
});

test('una rama recién creada se borra cuando la base avanza sin ella, porque no tenía nada que perder', () => {
  conRemoto((repo) => {
    repo.git('branch', 'nueva', 'dev');
    ramaDeTrabajo(repo, 'change/otra');
    integrarA(repo, 'change/otra', 'dev');

    const informe = revisarRamas(repo.raiz, RAMAS, { limpiar: true });
    assert.ok(informe.integradas.some((r) => r.rama === 'nueva' && r.donde === 'local'));
  });
});

test('una rama contenida sólo en una rama de protegidas ya entró y se borra: criterio 3', () => {
  conRemoto((repo) => {
    repo.git('branch', 'dev-sprint-2', 'dev');
    repo.git('push', '-q', 'origin', 'dev-sprint-2');
    ramaDeTrabajo(repo, 'feat/del-sprint', 'sprint.txt', 'dev-sprint-2');
    integrarA(repo, 'feat/del-sprint', 'dev-sprint-2');

    const informe = revisarRamas(repo.raiz, RAMAS, { limpiar: true });
    assert.deepEqual(
      informe.integradas.map((r) => `${r.donde} ${r.base}`).sort(),
      ['local origin/dev-sprint-2', 'origin origin/dev-sprint-2'],
    );
    assert.ok(locales(repo).includes('dev-sprint-2'), 'la protegida no se toca');
  });
});

test('una rama integrada por squash queda viva: no se puede probar que entró: criterio 4', () => {
  conRemoto((repo) => {
    ramaDeTrabajo(repo, 'feat/squash');
    repo.git('merge', '-q', '--squash', 'feat/squash');
    repo.commit('squash de feat/squash');
    repo.git('push', '-q', 'origin', 'dev');

    const informe = revisarRamas(repo.raiz, RAMAS, { limpiar: true });
    assert.deepEqual(informe.integradas, []);
    assert.deepEqual(informe.vivas, ['feat/squash']);
  });
});

test('la sincronía dice qué le falta a cada rama y no cambia el código de salida: criterio 5', () => {
  conRemoto((repo) => {
    const alineadas = revisarRamas(repo.raiz, RAMAS);
    assert.deepEqual(alineadas.sincronia.map(lineaDeSincronia), ['✓ dev y qa alineadas', '✓ qa y prod alineadas']);

    // Un hotfix que entró directo a prod, y trabajo en dev sin promover.
    ramaDeTrabajo(repo, 'hotfix/1', 'hotfix.txt', 'prod');
    integrarA(repo, 'hotfix/1', 'prod');
    ramaDeTrabajo(repo, 'change/CHG-003');
    integrarA(repo, 'change/CHG-003', 'dev');

    const informe = revisarRamas(repo.raiz, RAMAS);
    const [devQa, qaProd] = informe.sincronia;
    assert.equal(qaProd?.faltan, 2, 'el commit del hotfix y su merge');
    assert.match(lineaDeSincronia(qaProd!), /a qa le faltan 2 commits de prod/);
    assert.equal(devQa?.faltan, 0);
    assert.equal(devQa?.porPromover, 2);
    assert.match(lineaDeSincronia(devQa!), /dev tiene 2 commits por promover a qa/);
    assert.equal(codigoDeRamas(informe), 0);
    assert.ok(locales(repo).includes('qa'), 'ni qa ni prod se mueven');
  });
});

test('--integrar deja la rama en dev con merge sin avance rápido, empujada y borrada: criterio 6', () => {
  conRemoto((repo) => {
    ramaDeTrabajo(repo, 'change/CHG-002');
    repo.git('switch', '-q', 'change/CHG-002');

    const informe = revisarRamas(repo.raiz, RAMAS, { integrar: 'change/CHG-002' });

    assert.deepEqual(informe.integracion, {
      rama: 'change/CHG-002',
      destino: 'dev',
      integrada: true,
      borradaLocal: true,
      borradaRemota: true,
    });
    assert.equal(codigoDeRamas(informe), 0);
    assert.equal(repo.git('branch', '--show-current').trim(), 'dev');
    const padres = repo.git('log', '-1', '--format=%P', 'origin/dev').trim().split(' ');
    assert.equal(padres.length, 2, 'un merge, no un avance rápido');
    assert.ok(!locales(repo).includes('change/CHG-002'));
    assert.ok(!repo.enRemoto().includes('change/CHG-002'));
  });
});

test('--integrar con conflicto aborta, vuelve a la rama y no empuja nada: criterio 7', () => {
  conRemoto((repo) => {
    repo.escribir('a.txt', 'dev\n');
    repo.commit('dev cambia a.txt');
    repo.git('push', '-q', 'origin', 'dev');
    const devAntes = repo.git('rev-parse', 'origin/dev').trim();
    repo.git('switch', '-q', '-c', 'change/choca', 'dev~1');
    repo.escribir('a.txt', 'rama\n');
    repo.commit('la rama cambia a.txt');

    const informe = revisarRamas(repo.raiz, RAMAS, { integrar: 'change/choca' });

    assert.equal(informe.integracion?.integrada, false);
    assert.match(informe.integracion?.error ?? '', /conflictos/);
    assert.equal(codigoDeRamas(informe), 1);
    assert.equal(repo.git('branch', '--show-current').trim(), 'change/choca');
    assert.throws(() => repo.git('rev-parse', '-q', '--verify', 'MERGE_HEAD'), 'sin merge a medias');
    assert.equal(repo.git('rev-parse', 'origin/dev').trim(), devAntes);
    assert.ok(locales(repo).includes('change/choca'));
  });
});

test('--integrar con el árbol sucio no empieza: criterio 7', () => {
  conRemoto((repo) => {
    ramaDeTrabajo(repo, 'change/sucia');
    repo.git('switch', '-q', 'change/sucia');
    repo.escribir('sin-commit.txt', 'x\n');

    const informe = revisarRamas(repo.raiz, RAMAS, { integrar: 'change/sucia' });

    assert.match(informe.integracion?.error ?? '', /sin commit/);
    assert.equal(codigoDeRamas(informe), 1);
    assert.equal(repo.git('branch', '--show-current').trim(), 'change/sucia');
  });
});

test('--integrar una rama protegida o que no existe es error de uso', () => {
  conRemoto((repo) => {
    assert.throws(() => revisarRamas(repo.raiz, RAMAS, { integrar: 'qa' }), /protegida/);
    assert.throws(() => revisarRamas(repo.raiz, RAMAS, { integrar: 'no-existe' }), /no hay una rama local/);
  });
});

test('sin remoto, las bases son las ramas locales y no se borra nada remoto', () => {
  const repo = crearRepo();
  try {
    repo.commit('inicio');
    repo.git('switch', '-q', '-c', 'change/local');
    repo.commit('trabajo');
    repo.git('switch', '-q', 'main');
    repo.git('merge', '-q', '--no-ff', '--no-edit', 'change/local');

    const informe = revisarRamas(repo.raiz, { promocion: ['main'], protegidas: [] }, { limpiar: true });
    assert.equal(informe.remoto, false);
    assert.deepEqual(informe.integradas.map((r) => `${r.donde} ${r.rama} ${r.base}`), ['local change/local main']);
    assert.deepEqual(informe.sincronia, [], 'una sola rama no tiene pares');
    assert.match(reporteDeRamas(informe, 'pruebas'), /Sin remoto «origin»/);
  } finally {
    repo.limpiar();
  }
});

function correr(raiz: string, ...args: string[]) {
  return spawnSync(process.execPath, [CLI, 'ramas', '--raiz', raiz, ...args], { encoding: 'utf8' });
}

test('el comando sin AI-FIRST.md o sin «ramas» sale con 2 y dice cómo declararla: criterio 8', () => {
  conRemoto((repo) => {
    const sinContrato = correr(repo.raiz);
    assert.equal(sinContrato.status, 2);
    assert.match(sinContrato.stderr, /No hay AI-FIRST\.md/);

    repo.escribir('AI-FIRST.md', aiFirstMd());
    const sinRamas = correr(repo.raiz);
    assert.equal(sinRamas.status, 2);
    assert.match(sinRamas.stderr, /no declara «ramas»[\s\S]*promocion: \[dev, qa, prod\]/);
  });
});

test('el comando reporta en texto y en JSON, y rechaza banderas que no son suyas', () => {
  conRemoto((repo) => {
    repo.escribir('AI-FIRST.md', aiFirstMd('ramas:\n  promocion: [dev, qa, prod]'));
    ramaDeTrabajo(repo, 'change/CHG-004');
    integrarA(repo, 'change/CHG-004', 'dev');

    const texto = correr(repo.raiz);
    assert.equal(texto.status, 0, texto.stderr);
    assert.match(texto.stdout, /Promoción: dev → qa → prod/);
    assert.match(texto.stdout, /se borran con --limpiar/);
    assert.match(texto.stdout, /change\/CHG-004 {2}\(en origin\/dev\)/);
    assert.match(texto.stdout, /dev tiene 2 commits por promover a qa/);

    const json = correr(repo.raiz, '--json');
    assert.equal(json.status, 0);
    assert.equal((JSON.parse(json.stdout) as { modo: string }).modo, 'reporte');

    assert.equal(correr(repo.raiz, '--estricto').status, 2);
    const ambas = correr(repo.raiz, '--limpiar', '--integrar', 'x');
    assert.equal(ambas.status, 2);
    assert.match(ambas.stderr, /se contradicen/);
  });
});

test('la línea de sincronía concuerda en número: «le falta 1 commit… tráelo»', () => {
  const par = { abajo: 'qa', arriba: 'prod', porPromover: 0 };
  assert.equal(lineaDeSincronia({ ...par, faltan: 1 }), '⚠ a qa le falta 1 commit de prod: tráelo a qa con un merge de prod');
  assert.equal(lineaDeSincronia({ ...par, faltan: 3 }), '⚠ a qa le faltan 3 commits de prod: tráelos a qa con un merge de prod');
  assert.equal(lineaDeSincronia({ abajo: 'dev', arriba: 'qa', faltan: 0, porPromover: 1 }), '· dev tiene 1 commit por promover a qa');
});
