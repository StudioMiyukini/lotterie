import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testerEquite, pValeurKhiDeux, retards, attenteMoyenne, type Tirage } from './equite';
import { EUROMILLIONS } from './formats';

/** Generateur reproductible : un test qui depend de Math.random ment un jour sur vingt. */
function rng(graine: number): () => number {
  let s = graine >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function tirageEquitable(alea: () => number, k: number, n: number): number[] {
  const s = new Set<number>();
  while (s.size < k) s.add(1 + Math.floor(alea() * n));
  return [...s].sort((a, b) => a - b);
}

function historique(nb: number, alea: () => number, biais?: (v: number[]) => number[]): Tirage[] {
  const out: Tirage[] = [];
  for (let i = 0; i < nb; i++) {
    let p = tirageEquitable(alea, 5, 50);
    if (biais) p = biais(p);
    out.push({ date: `t${i}`, principaux: p, complementaires: tirageEquitable(alea, 2, 12) });
  }
  return out;
}

test('la p-valeur du chi-deux colle aux tables', () => {
  // Valeurs classiques : chi2 = df donne p proche de 0,5 pour df grand.
  assert.ok(Math.abs(pValeurKhiDeux(49, 49) - 0.469) < 0.01);
  assert.ok(Math.abs(pValeurKhiDeux(67.505, 49) - 0.04) < 0.01);
  assert.ok(Math.abs(pValeurKhiDeux(3.84, 1) - 0.05) < 0.005);
  assert.ok(Math.abs(pValeurKhiDeux(0, 10) - 1) < 1e-12);
});

test('un tirage equitable passe le test', () => {
  const h = historique(2000, rng(12345));
  const r = testerEquite(h, EUROMILLIONS, 'principaux');
  assert.equal(r.tirages, 2000);
  assert.ok(r.pValeur > 0.01, `p = ${r.pValeur}`);
  assert.match(r.verdict, /Rien à signaler|peu probable/);
});

test('une urne truquee est detectee', () => {
  // Le 7 sort deux fois plus souvent qu'il ne devrait.
  const alea = rng(999);
  const h = historique(2000, alea, (p) => (alea() < 0.15 ? [...new Set([7, ...p])].slice(0, 5).sort((a, b) => a - b) : p));
  const r = testerEquite(h, EUROMILLIONS, 'principaux');
  assert.ok(r.pValeur < 0.001, `p = ${r.pValeur} — le trucage aurait dû ressortir`);
  const sept = r.numeros.find((n) => n.numero === 7)!;
  assert.ok(sept.ecartReduit > 4, `écart réduit du 7 : ${sept.ecartReduit}`);
});

test('la bande a 95 % laisse passer environ 5 % des numeros par pur hasard', () => {
  // C'est le piege des comparaisons multiples : le test doit l'annoncer.
  const r = testerEquite(historique(700, rng(4242)), EUROMILLIONS, 'principaux');
  assert.equal(r.horsBandeAttendu, 2.5);
  assert.ok(r.horsBande <= 8, `${r.horsBande} numéros hors bande, ce serait beaucoup`);
});

test('tous les numeros ont la meme esperance de sorties', () => {
  const r = testerEquite(historique(500, rng(7)), EUROMILLIONS, 'principaux');
  assert.equal(r.numeros.length, 50);
  for (const n of r.numeros) assert.equal(n.attendu, 500 * 5 / 50);
});

test('les etoiles se testent comme les boules', () => {
  const r = testerEquite(historique(800, rng(31)), EUROMILLIONS, 'complementaires');
  assert.equal(r.numeros.length, 12);
  assert.equal(r.degresDeLiberte, 11);
});

test('le retard se compte en tirages depuis la derniere sortie', () => {
  const h: Tirage[] = [
    { date: 'a', principaux: [1, 2, 3, 4, 5], complementaires: [1, 2] },
    { date: 'b', principaux: [6, 7, 8, 9, 10], complementaires: [3, 4] },
  ];
  const r = retards(h, EUROMILLIONS, 'principaux');
  assert.equal(r.get(1), 0);   // sorti au tirage le plus recent
  assert.equal(r.get(6), 1);   // sorti au precedent
  assert.equal(r.get(40), 2);  // jamais vu : autant que l'historique
});

test('l\'attente moyenne d\'un numero ne depend pas de son retard', () => {
  // Dix tirages pour un numero EuroMillions, un sur cinq pour une etoile.
  assert.equal(attenteMoyenne(EUROMILLIONS, 'principaux'), 10);
  assert.equal(attenteMoyenne(EUROMILLIONS, 'complementaires'), 6);
});
