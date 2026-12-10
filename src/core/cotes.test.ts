import { test } from 'node:test';
import assert from 'node:assert/strict';
import { binom, rapport, nombreDeGrilles } from './combinatoire';
import { cotes, probaRang, grillesPossibles, probaGagnerQuelqueChose } from './cotes';
import { EUROMILLIONS, LOTO_FR } from './formats';

test('binom donne les valeurs connues', () => {
  assert.equal(binom(5, 0), 1n);
  assert.equal(binom(5, 5), 1n);
  assert.equal(binom(49, 5), 1_906_884n);
  assert.equal(binom(50, 5), 2_118_760n);
  assert.equal(binom(12, 2), 66n);
});

test('binom est symetrique et nul hors bornes', () => {
  for (let k = 0; k <= 20; k++) assert.equal(binom(20, k), binom(20, 20 - k));
  assert.equal(binom(5, 6), 0n);
  assert.equal(binom(5, -1), 0n);
});

test('binom reste exact la ou un flottant ne l\'est plus', () => {
  // C(80,40) depasse 2^53 : un calcul en Number renverrait un entier faux.
  const c = binom(80, 40);
  assert.equal(c, 107507208733336176461620n);
  assert.ok(c > BigInt(Number.MAX_SAFE_INTEGER));
});

test('rapport garde la precision sur de tres grands entiers', () => {
  assert.equal(rapport(1n, 4n), 0.25);
  const p = rapport(1n, binom(50, 5) * binom(12, 2));
  assert.ok(Math.abs(p - 1 / 139_838_160) < 1e-20);
});

test('le gros lot EuroMillions est bien une chance sur 139 838 160', () => {
  assert.equal(grillesPossibles(EUROMILLIONS), 139_838_160n);
  const rang1 = cotes(EUROMILLIONS)[0]!;
  assert.equal(Math.round(rang1.uneChanceSur), 139_838_160);
});

test('le gros lot du Loto est bien une chance sur 19 068 840', () => {
  assert.equal(grillesPossibles(LOTO_FR), 19_068_840n);
  const rang1 = cotes(LOTO_FR)[0]!;
  assert.equal(Math.round(rang1.uneChanceSur), 19_068_840);
});

test('les probabilites de tous les cas possibles somment a 1', () => {
  for (const f of [EUROMILLIONS, LOTO_FR]) {
    let total = 0;
    const c = f.complementaires;
    for (let i = 0; i <= f.principaux.tires; i++) {
      for (let j = 0; j <= (c ? c.tires : 0); j++) total += probaRang(f, i, j);
    }
    assert.ok(Math.abs(total - 1) < 1e-12, `${f.id} : somme = ${total}`);
  }
});

test('les grilles gagnantes de chaque rang tiennent dans le total', () => {
  for (const f of [EUROMILLIONS, LOTO_FR]) {
    const somme = cotes(f).reduce((s, c) => s + c.grillesGagnantes, 0n);
    assert.ok(somme < grillesPossibles(f), `${f.id} : ${somme} >= ${grillesPossibles(f)}`);
  }
});

test('le rang 1 est toujours le plus rare de tous', () => {
  for (const f of [EUROMILLIONS, LOTO_FR]) {
    const p = cotes(f).map((c) => c.probabilite);
    for (let i = 1; i < p.length; i++) {
      assert.ok(p[i]! > p[0]!, `${f.id} : le rang ${i + 1} devrait être plus fréquent que le gros lot`);
    }
  }
});

test('les rangs du Loto ne sont PAS ordonnes par rarete', () => {
  // Constat contre-intuitif, et c'est bien le classement officiel : les rangs
  // sont ordonnes par gain, pas par probabilite. Trouver 2 numeros (rang 8)
  // arrive presque deux fois plus souvent que 1 numero + le n° chance
  // (rang 9), pourtant moins bien classe. Un joueur qui lit « rang 8 » comme
  // « plus dur que le rang 9 » se trompe.
  const p = cotes(LOTO_FR).map((c) => c.probabilite);
  assert.ok(p[7]! > p[8]!, 'le rang 8 devrait être plus fréquent que le rang 9');
  assert.ok(p[7]! / p[8]! > 1.7);
});

test('les rangs d\'EuroMillions, eux, sont bien ordonnes du plus rare au plus frequent', () => {
  const p = cotes(EUROMILLIONS).map((c) => c.probabilite);
  for (let i = 1; i < p.length; i++) {
    assert.ok(p[i]! >= p[i - 1]!, `rang ${i + 1} plus rare que le précédent`);
  }
});

test('gagner quelque chose reste rare, mais pas rarissime', () => {
  const p = probaGagnerQuelqueChose(EUROMILLIONS);
  // La FDJ annonce « 1 chance sur 13 » de gagner un rang quelconque.
  assert.ok(1 / p > 12 && 1 / p < 14, `une chance sur ${(1 / p).toFixed(1)}`);
});

test('nombreDeGrilles est coherent avec le total du format', () => {
  assert.equal(nombreDeGrilles(50, 5), binom(50, 5));
});
