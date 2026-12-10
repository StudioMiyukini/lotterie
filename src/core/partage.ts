/*
 * @id     lotterie.partage
 * @do     mesurer_partage_grille
 * @role   donnee
 * @layer  core
 * @human  Le seul levier réel : combien de gens jouent la même grille, d'après les biais mesurés (dates, consécutifs) sur 682 tirages.
 */
// Le seul levier reel : avec qui vous partagez.
//
// Aucune grille n'a plus de chances de sortir qu'une autre — c'est le point de
// depart de toute cette application. Mais toutes les grilles ne sont pas jouees
// autant : les joueurs choisissent leurs numeros, et ils les choisissent mal,
// toujours de la meme facon. Une grille que peu de monde joue rapporte donc
// **plus** quand elle gagne, pour exactement la meme probabilite de gagner.
//
// C'est la seule facon honnete d'ameliorer l'esperance d'une grille, et elle ne
// promet rien sur le fait de gagner.
//
// ---------------------------------------------------------------------------
// Comment ces coefficients ont ete mesures
// ---------------------------------------------------------------------------
//
// Ils ne sont pas supposes : ils sortent des 682 tirages EuroMillions du
// 04/02/2020 au 14/08/2026 publies par la FDJ, qui donnent le **nombre de
// gagnants par rang**. La methode :
//
//   • Le rang 3 (5 numeros, 0 etoile) compte les joueurs ayant exactement la
//     combinaison tiree. Il est donc directement proportionnel a la popularite
//     de cette combinaison.
//   • Le rang 13 (2 numeros) compte des millions de joueurs et ne depend
//     pratiquement que du nombre de grilles vendues ce soir-la. Il sert de
//     temoin pour neutraliser l'affluence.
//   • Le rapport rang 3 / rang 13, moyenne par categorie de tirage, mesure donc
//     la popularite d'un type de grille, a affluence egale.
//
// Ce qu'on trouve, et qui est le contraire d'une intuition :
//
//   • **Les dates comptent enormement.** Un tirage dont les 5 numeros sont tous
//     inferieurs ou egaux a 31 est partage 1,85 fois plus qu'un tirage qui n'en
//     compte que deux. Les gens jouent des jours de naissance.
//   • **Les numeros consecutifs sont fuis.** Un tirage contenant une paire
//     consecutive est partage 16 % de moins. Deux numeros qui se suivent
//     « n'ont pas l'air aleatoires », donc personne ne les joue.
//   • **La somme des numeros ne dit rien.** Elle semblait compter — les sommes
//     basses paraissaient 40 % plus partagees — mais a nombre de numeros <= 31
//     fixe, l'effet disparait entierement (indices 92, 102, 91). C'etait l'effet
//     « dates » deguise : peu de numeros bas donne mecaniquement une somme
//     basse. Elle est donc **exclue du modele**, ce qui est le genre de chose
//     qu'un modele ajuste sans reflechir aurait garde.

import type { Format } from './formats';

export interface Provenance {
  source: string;
  tirages: number;
  periode: string;
  methode: string;
}

export const PROVENANCE: Provenance = {
  source: 'FDJ — historique officiel EuroMillions',
  tirages: 682,
  periode: '04/02/2020 → 14/08/2026',
  methode: 'rapport gagnants rang 3 (5+0) / gagnants rang 13 (2+0), par catégorie',
};

interface Palier { seuil: number; coefficient: number; tirages: number }

/**
 * Effet « dates de naissance », par nombre de numeros <= 31 dans la grille.
 * Le saut est brutal a 5 : c'est la grille entierement composee de jours.
 */
export const EFFET_DATES: Palier[] = [
  { seuil: 1, coefficient: 0.87, tirages: 29 },
  { seuil: 2, coefficient: 0.84, tirages: 173 },
  { seuil: 3, coefficient: 0.97, tirages: 260 },
  { seuil: 4, coefficient: 1.01, tirages: 164 },
  { seuil: 5, coefficient: 1.56, tirages: 56 },
];

/** Effet « numeros qui se suivent », par nombre de paires consecutives. */
export const EFFET_CONSECUTIFS: Palier[] = [
  { seuil: 0, coefficient: 1.06, tirages: 435 },
  { seuil: 1, coefficient: 0.89, tirages: 218 },
  { seuil: 2, coefficient: 0.90, tirages: 29 },
];

/*
 * @id     lotterie.partage.coefficient
 * @do     choisir_palier
 * @role   donnee
 * @layer  core
 * @human  Choisit le palier de coefficient dont le seuil s'applique à une valeur donnée.
 */
function coefficient(paliers: Palier[], valeur: number): Palier {
  let choisi = paliers[0]!;
  for (const p of paliers) if (valeur >= p.seuil) choisi = p;
  return choisi;
}

export interface Analyse {
  /** Combien de numeros de la grille sont <= 31. */
  nombreDeDates: number;
  /** Combien de paires de numeros se suivent. */
  pairesConsecutives: number;
  /**
   * Combien de fois plus (ou moins) cette grille est jouee que la moyenne.
   * 1,00 = grille ordinaire. 0,75 = un quart de partageurs en moins.
   */
  indiceDePartage: number;
  /** Le gain est multiplie par ceci, a probabilite de gagner inchangee. */
  gainRelatif: number;
  remarques: string[];
}

/** Combien de paires de numeros consecutifs contient une grille. */
/*
 * @id     lotterie.partage.pairesConsecutives
 * @do     compter_paires_consecutives
 * @role   donnee
 * @layer  core
 * @human  Combien de paires de numéros se suivent dans une grille.
 */
export function pairesConsecutives(numeros: number[]): number {
  const t = [...numeros].sort((a, b) => a - b);
  let n = 0;
  for (let i = 1; i < t.length; i++) if (t[i]! - t[i - 1]! === 1) n++;
  return n;
}

/**
 * Juge une grille sur le seul critere qui varie : combien de gens la jouent.
 *
 * Ne dit **rien** sur sa probabilite de sortir, qui est la meme pour toutes.
 */
/*
 * @id     lotterie.partage.analyserGrille
 * @do     analyser_partage
 * @role   donnee
 * @layer  core
 * @human  Juge une grille sur le seul critère qui varie — combien de gens la jouent — sans rien dire de sa probabilité de sortir.
 */
export function analyserGrille(numeros: number[]): Analyse {
  const dates = numeros.filter((n) => n <= 31).length;
  const consec = pairesConsecutives(numeros);
  const cDates = coefficient(EFFET_DATES, dates);
  const cConsec = coefficient(EFFET_CONSECUTIFS, consec);
  const indice = cDates.coefficient * cConsec.coefficient;

  const remarques: string[] = [];
  if (dates >= 5) {
    remarques.push('Tous vos numéros sont ≤ 31 : c\'est la grille « anniversaires », la plus jouée de toutes. À gain égal vous le partagerez avec beaucoup plus de monde.');
  } else if (dates <= 2) {
    remarques.push('Peu de numéros ≤ 31 : vous échappez au réflexe des dates de naissance, qui est le biais le plus massif.');
  }
  if (consec >= 1) {
    remarques.push('Vous avez des numéros qui se suivent. Les joueurs les évitent parce qu\'ils « n\'ont pas l\'air tirés au sort » — ils sortent pourtant tout autant, et vous partagerez moins.');
  } else {
    remarques.push('Aucun numéro consécutif. En ajouter une paire ne change pas vos chances et réduit le partage d\'environ 16 %.');
  }

  return {
    nombreDeDates: dates,
    pairesConsecutives: consec,
    indiceDePartage: indice,
    gainRelatif: 1 / indice,
    remarques,
  };
}

/**
 * Propose une grille aussi peu jouee que possible.
 *
 * Elle n'a **pas** plus de chances de sortir que la votre. Elle rapporte
 * davantage le jour improbable ou elle sort.
 */
/*
 * @id     lotterie.partage.grillePeuJouee
 * @do     proposer_grille_peu_jouee
 * @role   donnee
 * @layer  core
 * @human  Propose une grille aussi peu jouée que possible — mêmes chances de sortir, davantage à toucher le jour où elle sort.
 */
export function grillePeuJouee(format: Format, tirageAleatoire: () => number): number[] {
  const { tires: k, parmi: n } = format.principaux;
  const hauts: number[] = [];
  for (let i = 32; i <= n; i++) hauts.push(i);

  // Deux numeros hauts qui se suivent, puis des hauts isoles : on cumule les
  // deux effets mesures sans jamais toucher a la probabilite de sortie.
  const depart = 32 + Math.floor(tirageAleatoire() * (n - 33));
  const grille = new Set<number>([depart, depart + 1]);
  while (grille.size < k) {
    const c = hauts[Math.floor(tirageAleatoire() * hauts.length)]!;
    if (!grille.has(c) && !grille.has(c - 1) && !grille.has(c + 1)) grille.add(c);
    else if (grille.size < k && hauts.every((h) => grille.has(h))) break;
  }
  return [...grille].sort((a, b) => a - b);
}
