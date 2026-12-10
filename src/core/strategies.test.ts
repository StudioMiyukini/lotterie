import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classerNumeros, construireGrille, STRATEGIES, strategieParId } from './strategies';
import { backtester, verdictBacktest } from './backtest';
import { EUROMILLIONS } from './formats';
import type { TirageComplet } from './tirages';

function tirage(principaux: number[], complementaires: number[] = [1, 2]): TirageComplet {
  return { date: '', principaux: [...principaux].sort((a, b) => a - b), complementaires, rangs: [] };
}

/** Flux reproductible : un test qui depend de Math.random ment un jour sur vingt. */
function rng(graine: number): () => number {
  let s = graine >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Historique parfaitement uniforme : chaque numero sort exactement `blocs` fois.
 * Dix tirages couvrent les cinquante numeros une fois chacun.
 */
function historiqueUniforme(blocs: number): TirageComplet[] {
  const out: TirageComplet[] = [];
  for (let b = 0; b < blocs; b++) {
    for (let d = 0; d < 10; d++) {
      out.push(tirage([d * 5 + 1, d * 5 + 2, d * 5 + 3, d * 5 + 4, d * 5 + 5]));
    }
  }
  return out;
}

test('les chauds sortent en tete, les froids en queue', () => {
  const h = [
    ...Array.from({ length: 20 }, () => tirage([7, 8, 9, 10, 11])),
    ...Array.from({ length: 3 }, () => tirage([40, 41, 42, 43, 44])),
  ];
  const chauds = classerNumeros(h, EUROMILLIONS, 'principaux', 'chauds');
  const froids = classerNumeros(h, EUROMILLIONS, 'principaux', 'froids');
  assert.deepEqual(chauds.slice(0, 5).map((x) => x.numero).sort((a, b) => a - b), [7, 8, 9, 10, 11]);
  assert.equal(chauds[0]!.score, 20);
  assert.equal(froids[0]!.score, 0, 'un numéro jamais sorti est le plus froid');
});

test('le retard compte les tirages depuis la derniere sortie', () => {
  const h = [
    tirage([1, 2, 3, 4, 5]),
    tirage([6, 7, 8, 9, 10]),
    tirage([11, 12, 13, 14, 15]),
  ];
  const r = classerNumeros(h, EUROMILLIONS, 'principaux', 'retard');
  const parNum = new Map(r.map((x) => [x.numero, x.score]));
  assert.equal(parNum.get(1), 0, 'sorti au tirage le plus récent');
  assert.equal(parNum.get(6), 1);
  assert.equal(parNum.get(11), 2);
  assert.equal(parNum.get(50), 3, 'jamais vu : autant que tout l\'historique');
});

test('chaque strategie compose une grille valide', () => {
  const h = historiqueUniforme(10);
  for (const s of STRATEGIES) {
    const g = construireGrille(h, EUROMILLIONS, s.id, rng(7));
    assert.equal(g.principaux.length, 5, s.id);
    assert.equal(new Set(g.principaux).size, 5, `${s.id} : numéros répétés`);
    assert.ok(g.principaux.every((x) => x >= 1 && x <= 50), `${s.id} : hors bornes`);
    assert.equal(g.complementaires.length, 2, s.id);
    assert.equal(new Set(g.complementaires).size, 2, `${s.id} : étoiles répétées`);
    assert.ok(g.complementaires.every((x) => x >= 1 && x <= 12), `${s.id} : étoile hors bornes`);
  }
});

test('la strategie « moins partagee » evite les numeros de dates', () => {
  const g = construireGrille(historiqueUniforme(10), EUROMILLIONS, 'peu-joue', rng(3));
  assert.ok(g.principaux.every((x) => x > 31), `${g.principaux} contient un numéro ≤ 31`);
});

test('les affinites partent du numero le plus sorti', () => {
  const h = [
    ...Array.from({ length: 30 }, () => tirage([13, 21, 34, 45, 49])),
    ...historiqueUniforme(2),
  ];
  const r = classerNumeros(h, EUROMILLIONS, 'principaux', 'affinites');
  assert.deepEqual(r.slice(0, 5).map((x) => x.numero).sort((a, b) => a - b), [13, 21, 34, 45, 49]);
});

// ---------------------------------------------------------------------------
// Le backtest.
// ---------------------------------------------------------------------------

test('le backtest ne regarde JAMAIS le tirage qu\'il teste', () => {
  // C'est la seule erreur qui rendrait tout le reste faux, et elle est
  // invisible : un backtest qui lit l'avenir affiche des resultats
  // spectaculaires et parfaitement mensongers.
  //
  // Montage : cent tirages d'un historique parfaitement uniforme — chaque
  // numero y sort dix fois — puis, en tete, un tirage cible compose des cinq
  // plus grands numeros. Sur cet historique plat, « les chauds » departage a
  // egalite par numero croissant et doit proposer 1-2-3-4-5. Si le backtest
  // laissait fuir le tirage cible dans l'historique, 46 a 50 y gagneraient une
  // sortie de plus, passeraient en tete, et la grille deviendrait 46-47-48-49-50.
  const h = [tirage([46, 47, 48, 49, 50]), ...historiqueUniforme(10)];
  assert.equal(h.length, 101);

  const grilleSansFuite = construireGrille(h.slice(1), EUROMILLIONS, 'chauds');
  assert.deepEqual(grilleSansFuite.principaux, [1, 2, 3, 4, 5]);

  const r = backtester(h, EUROMILLIONS, 'chauds', { echauffement: 100 });
  assert.equal(r.testes, 1, 'un seul tirage testable avec cet échauffement');
  assert.equal(r.moyenneTrouves, 0, 'la grille 1-2-3-4-5 ne trouve rien dans 46-47-48-49-50');
  assert.equal(r.distribution[0], 1);
});

test('le backtest sait detecter un effet quand il y en a un', () => {
  // Contre-epreuve du test precedent : si la mesure ne pouvait rien detecter,
  // « aucun effet » ne voudrait rien dire. Ici le tirage repete toujours les
  // memes numeros, donc « les chauds » les trouve tous.
  const h = Array.from({ length: 200 }, () => tirage([3, 14, 15, 26, 35]));
  const r = backtester(h, EUROMILLIONS, 'chauds', { echauffement: 100 });
  assert.equal(r.moyenneTrouves, 5, 'devrait trouver les cinq numéros à chaque fois');
  // 70 écarts-types. Le seuil est bas exprès : ce test vérifie que la mesure
  // sait crier, pas jusqu'où elle crie.
  assert.ok(r.z > 20, `z = ${r.z}`);
  assert.match(verdictBacktest(r), /Inhabituel|erreurs-types/);
});

test('sur un tirage equitable, aucune strategie ne bat la theorie', () => {
  const alea = rng(20260816);
  const h: TirageComplet[] = [];
  for (let i = 0; i < 700; i++) {
    const s = new Set<number>();
    while (s.size < 5) s.add(1 + Math.floor(alea() * 50));
    const e = new Set<number>();
    while (e.size < 2) e.add(1 + Math.floor(alea() * 12));
    h.push(tirage([...s], [...e]));
  }
  for (const st of STRATEGIES) {
    const r = backtester(h, EUROMILLIONS, st.id, { echauffement: 100, alea: rng(11) });
    assert.equal(r.attenduTheorique, 0.5, 'k²/n pour 5 parmi 50');
    assert.ok(Math.abs(r.z) < 3, `${st.id} : z = ${r.z.toFixed(2)} — un effet aurait dû être impossible`);
  }
});

test('la distribution du backtest somme au nombre de tirages testes', () => {
  const h = historiqueUniforme(20);
  const r = backtester(h, EUROMILLIONS, 'retard', { echauffement: 100 });
  assert.equal(r.distribution.reduce((a, b) => a + b, 0), r.testes);
  assert.equal(r.distribution.length, 6, 'de 0 à 5 bons numéros');
  assert.equal(r.mise, r.testes * EUROMILLIONS.prixGrille);
});

test('chaque strategie annonce ce qu\'elle promet et ce qu\'elle fait', () => {
  for (const s of STRATEGIES) {
    assert.equal(strategieParId(s.id), s);
    assert.ok(s.promesse.length > 10, s.id);
    assert.ok(s.realite.length > 10, s.id);
  }
  assert.throws(() => strategieParId('miracle' as never), /inconnue/);
});
