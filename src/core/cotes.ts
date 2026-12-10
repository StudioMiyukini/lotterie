/*
 * @id     lotterie.cotes
 * @do     calculer_cotes_exactes
 * @role   donnee
 * @layer  core
 * @human  Les cotes exactes d'un format : probabilité de chaque rang, invariante, qu'aucun historique ne déplace.
 */
// Les cotes exactes d'un format.
//
// C'est la seule chose de cette application qui reponde vraiment a « quelle est
// la probabilite du prochain tirage » : elle vaut ce qu'elle vaut avant chaque
// tirage, identique a jamais, et aucun historique ne la deplace d'un iota.
//
// Pour un tirage de `k` numeros parmi `n` et `b` complementaires parmi `m`,
// la probabilite qu'une grille en trouve exactement `i` et `j` vaut :
//
//     C(k,i) · C(n-k, k-i)     C(b,j) · C(m-b, b-j)
//     --------------------  ×  --------------------
//            C(n,k)                   C(m,b)
//
// Le premier facteur est hypergeometrique : parmi les `k` numeros que porte la
// grille, `i` figurent au tirage, et les `k-i` restants sont pris parmi les
// `n-k` numeros non tires. Le second dit la meme chose pour l'urne annexe. Les
// deux urnes etant independantes, on multiplie.

import { binom, rapport } from './combinatoire';
import type { Format, Rang } from './formats';

export interface Cote {
  rang: Rang;
  /** Probabilite qu'une grille simple decroche exactement ce rang. */
  probabilite: number;
  /** La meme, dite « une chance sur N ». */
  uneChanceSur: number;
  /** Nombre de grilles qui decrochent ce rang, sur le total. */
  grillesGagnantes: bigint;
}

/** Probabilite d'obtenir exactement `i` bons parmi `k` tires dans une urne de `n`. */
/*
 * @id     lotterie.cotes.probaHypergeometrique
 * @do     calculer_proba_hypergeometrique
 * @role   donnee
 * @layer  core
 * @human  Probabilité d'obtenir exactement i bons parmi k tirés dans une urne de n.
 */
export function probaHypergeometrique(n: number, k: number, i: number): number {
  return rapport(binom(k, i) * binom(n - k, k - i), binom(n, k));
}

/** Probabilite d'un rang precis : `i` principaux et `j` complementaires. */
/*
 * @id     lotterie.cotes.probaRang
 * @do     calculer_proba_rang
 * @role   donnee
 * @layer  core
 * @human  Probabilité d'un rang précis : i numéros principaux et j complémentaires, les deux urnes croisées.
 */
export function probaRang(format: Format, i: number, j: number): number {
  const { tires: k, parmi: n } = format.principaux;
  const principal = binom(k, i) * binom(n - k, k - i);
  if (!format.complementaires) {
    return j === 0 ? rapport(principal, binom(n, k)) : 0;
  }
  const { tires: b, parmi: m } = format.complementaires;
  const annexe = binom(b, j) * binom(m - b, b - j);
  return rapport(principal * annexe, binom(n, k) * binom(m, b));
}

/** Nombre de grilles distinctes du format. */
/*
 * @id     lotterie.cotes.grillesPossibles
 * @do     compter_grilles_format
 * @role   donnee
 * @layer  core
 * @human  Nombre de grilles distinctes du format, urnes principale et annexe multipliées.
 */
export function grillesPossibles(format: Format): bigint {
  const total = binom(format.principaux.parmi, format.principaux.tires);
  if (!format.complementaires) return total;
  return total * binom(format.complementaires.parmi, format.complementaires.tires);
}

/** Les cotes de tous les rangs, du plus riche au plus pauvre. */
/*
 * @id     lotterie.cotes.cotes
 * @do     lister_cotes_rangs
 * @role   donnee
 * @layer  core
 * @human  Les cotes de tous les rangs, du plus riche au plus pauvre (probabilité, une-chance-sur-N, grilles gagnantes).
 */
export function cotes(format: Format): Cote[] {
  const { tires: k, parmi: n } = format.principaux;
  const c = format.complementaires;
  return format.rangs.map((rang) => {
    const p = probaRang(format, rang.principaux, rang.complementaires);
    const principal = binom(k, rang.principaux) * binom(n - k, k - rang.principaux);
    const annexe = c ? binom(c.tires, rang.complementaires) * binom(c.parmi - c.tires, c.tires - rang.complementaires) : 1n;
    return {
      rang,
      probabilite: p,
      uneChanceSur: p > 0 ? 1 / p : Infinity,
      grillesGagnantes: principal * annexe,
    };
  });
}

/** Probabilite de gagner quelque chose, tous rangs confondus. */
/*
 * @id     lotterie.cotes.probaGagnerQuelqueChose
 * @do     calculer_proba_gagner
 * @role   donnee
 * @layer  core
 * @human  Probabilité de gagner quelque chose, tous rangs confondus.
 */
export function probaGagnerQuelqueChose(format: Format): number {
  return cotes(format).reduce((s, c) => s + c.probabilite, 0);
}
