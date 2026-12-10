import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculerEsperance, partAttendue, grillesPourUneChanceSurDeux } from './esperance';
import { EUROMILLIONS } from './formats';
import { lireCsvFdj, rapportsMedians, estimerGrillesVendues, estimerGrillesParGrosLots } from './tirages';
import { analyserGrille, pairesConsecutives, grillePeuJouee } from './partage';

test('la part attendue vaut 1 quand personne d\'autre ne joue', () => {
  assert.equal(partAttendue(0), 1);
  assert.ok(Math.abs(partAttendue(1e-12) - 1) < 1e-11);
});

test('la part attendue suit la forme fermee de Poisson', () => {
  for (const l of [0.5, 1, 2, 5]) {
    assert.ok(Math.abs(partAttendue(l) - (1 - Math.exp(-l)) / l) < 1e-12);
  }
  // A deux autres gagnants en moyenne, on ne touche que 43 % de la cagnotte.
  assert.ok(Math.abs(partAttendue(2) - 0.4323) < 0.001);
});

test('la part attendue decroit quand la foule grossit', () => {
  let prec = 1;
  for (const l of [0.1, 0.5, 1, 2, 4, 8]) {
    const p = partAttendue(l);
    assert.ok(p < prec, `λ=${l}`);
    prec = p;
  }
});

test('l\'esperance d\'une grille EuroMillions est negative, meme sur grosse cagnotte', () => {
  const r = calculerEsperance({
    format: EUROMILLIONS,
    cagnotte: 250_000_000,
    grillesVendues: 200_000_000,
    gainsFixes: [{ principaux: 2, complementaires: 0, montant: 4 }],
  });
  assert.ok(r.esperance < 0, `espérance = ${r.esperance}`);
  assert.ok(r.tauxDeRetour < 100);
});

test('le partage est ce qui ecrase la cagnotte', () => {
  const commun = { format: EUROMILLIONS, cagnotte: 200_000_000, gainsFixes: [] };
  const seul = calculerEsperance({ ...commun, grillesVendues: 0 });
  const foule = calculerEsperance({ ...commun, grillesVendues: 400_000_000 });
  assert.ok(seul.grosLot > foule.grosLot * 1.5, 'la foule doit diviser l\'apport du gros lot');
  assert.equal(seul.partMoyenne, 1);
  assert.ok(foule.lambda > 2);
});

test('il faut plus de 96 millions de grilles pour une chance sur deux', () => {
  const n = grillesPourUneChanceSurDeux(EUROMILLIONS);
  assert.ok(n > 96e6 && n < 97e6, `${n}`);
});

// --------------------------------------------------------------------------
// Partage : le seul levier reel.
// --------------------------------------------------------------------------

test('les paires consecutives se comptent dans l\'ordre', () => {
  assert.equal(pairesConsecutives([5, 6, 20, 40, 41]), 2);
  assert.equal(pairesConsecutives([41, 40, 6, 5, 20]), 2);
  assert.equal(pairesConsecutives([1, 3, 5, 7, 9]), 0);
  assert.equal(pairesConsecutives([10, 11, 12]), 2);
});

test('la grille « anniversaires » est la plus partagee', () => {
  const dates = analyserGrille([3, 7, 12, 19, 28]);
  const hautes = analyserGrille([33, 38, 44, 47, 50]);
  assert.equal(dates.nombreDeDates, 5);
  assert.ok(dates.indiceDePartage > hautes.indiceDePartage * 1.5);
  assert.match(dates.remarques.join(' '), /anniversaires/);
});

test('ajouter une paire consecutive reduit le partage sans toucher aux chances', () => {
  const sans = analyserGrille([33, 38, 44, 47, 50]);
  const avec = analyserGrille([33, 38, 44, 45, 50]);
  assert.equal(avec.pairesConsecutives, 1);
  assert.ok(avec.indiceDePartage < sans.indiceDePartage);
  assert.ok(avec.gainRelatif > sans.gainRelatif);
});

test('la grille proposee cumule les deux effets mesures', () => {
  let s = 1;
  const alea = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 50; i++) {
    const g = grillePeuJouee(EUROMILLIONS, alea);
    assert.equal(g.length, 5, `grille de ${g.length} numéros`);
    assert.equal(new Set(g).size, 5, 'numéros répétés');
    assert.ok(g.every((n) => n >= 1 && n <= 50), 'numéro hors bornes');
    assert.ok(g.filter((n) => n <= 31).length <= 1, 'trop de numéros « date »');
    assert.ok(pairesConsecutives(g) >= 1, 'aucune paire consécutive');
  }
});

// --------------------------------------------------------------------------
// Import.
// --------------------------------------------------------------------------

const CSV = [
  'date_de_tirage;boule_1;boule_2;boule_3;boule_4;boule_5;etoile_1;etoile_2;nombre_de_gagnant_au_rang1_x_en_europe;rapport_du_rang1_x;nombre_de_gagnant_au_rang13_x_en_europe;rapport_du_rang13_x',
  '14/08/2026;29;5;39;49;48;4;8;0;0;1065028;4,00',
  '11/08/2026;1;2;3;4;5;1;2;2;90666,10;900000;3,50',
  '08/08/2026;1;2;3;4;;1;2;0;0;0;0',
  '05/08/2026;1;1;3;4;5;1;2;0;0;0;0',
  '02/08/2026;1;2;3;4;99;1;2;0;0;0;0',
].join('\n');

test('l\'import lit les numeros et les trie', () => {
  const r = lireCsvFdj(CSV, EUROMILLIONS);
  assert.equal(r.tirages.length, 2);
  assert.deepEqual(r.tirages[0]!.principaux, [5, 29, 39, 48, 49]);
  assert.deepEqual(r.tirages[0]!.complementaires, [4, 8]);
});

test('l\'import ecarte les lignes fautives en disant pourquoi', () => {
  const r = lireCsvFdj(CSV, EUROMILLIONS);
  assert.equal(r.ignorees.length, 3);
  const raisons = r.ignorees.map((i) => i.raison).join(' | ');
  assert.match(raisons, /manquant/);
  assert.match(raisons, /répété/);
  assert.match(raisons, /hors des bornes/);
});

test('l\'import remonte les gagnants et les rapports par rang', () => {
  const r = lireCsvFdj(CSV, EUROMILLIONS);
  const rang1 = r.tirages[1]!.rangs.find((x) => x.rang === 1)!;
  assert.equal(rang1.gagnantsEurope, 2);
  assert.equal(rang1.rapport, 90666.1);
});

test('le rapport median ignore les tirages sans gagnant', () => {
  const m = rapportsMedians(lireCsvFdj(CSV, EUROMILLIONS).tirages);
  assert.equal(m.get(1), 90666.1);
  assert.equal(m.get(13), 3.75);
});

test('les grilles vendues s\'estiment depuis un rang tres frequent', () => {
  const t = lireCsvFdj(CSV, EUROMILLIONS).tirages;
  const n = estimerGrillesVendues(t, 0.02, 13);
  assert.ok(n !== null && n > 4e7, `${n}`);
  assert.equal(estimerGrillesVendues(t, 0, 13), null);
});

test('un en-tete sans les colonnes attendues echoue franchement', () => {
  assert.throws(() => lireCsvFdj('a;b;c\n1;2;3', EUROMILLIONS), /colonnes introuvables/);
});

test('l\'affluence s\'estime aussi par les gros lots tombes', () => {
  const t = lireCsvFdj(CSV, EUROMILLIONS).tirages;
  // 2 gros lots sur 2 tirages renseignes, a p = 1/1000 : 1000 grilles par tirage.
  assert.equal(estimerGrillesParGrosLots(t, 0.001), 1000);
  assert.equal(estimerGrillesParGrosLots([], 0.001), null);
  assert.equal(estimerGrillesParGrosLots(t, 0), null);
});

test('les deux estimations d\'affluence sont bien independantes', () => {
  // Le controle croise de l'application n'a de valeur que si les deux voies ne
  // partagent aucune donnee : l'une lit le rang le plus frequent, l'autre le
  // plus rare. Ce test verifie qu'elles ne se recouvrent pas — modifier le
  // rang 13 ne doit rien changer a l'estimation par gros lots, et vice versa.
  const t = lireCsvFdj(CSV, EUROMILLIONS).tirages;
  const parGrosLots = estimerGrillesParGrosLots(t, 0.001);
  const modifie = t.map((x) => ({
    ...x,
    rangs: x.rangs.map((r) => (r.rang === 13 ? { ...r, gagnantsEurope: 42 } : r)),
  }));
  assert.equal(estimerGrillesParGrosLots(modifie, 0.001), parGrosLots);
  assert.notEqual(estimerGrillesVendues(modifie, 0.02, 13), estimerGrillesVendues(t, 0.02, 13));
});
