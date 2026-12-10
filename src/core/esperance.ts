/*
 * @id     lotterie.esperance
 * @do     calculer_esperance_grille
 * @role   donnee
 * @layer  core
 * @human  Ce que rapporte une grille en moyenne, partage du gros lot compris — le chiffre qui dit si ça vaut le coup.
 */
// Ce que rapporte une grille, en moyenne.
//
// L'esperance est le seul chiffre qui reponde a « est-ce que ca vaut le coup »,
// et elle a une particularite que les communicants de loterie ne mettent pas en
// avant : **le gros lot se partage**. Quand la cagnotte monte, le nombre de
// grilles vendues monte avec elle, donc la probabilite de partager monte aussi.
// C'est ce qui empeche l'esperance de devenir positive meme sur les cagnottes
// spectaculaires.
//
// Si `T` autres grilles sont en jeu et que chacune a la probabilite `p` de
// decrocher le gros lot, le nombre d'autres gagnants suit approximativement une
// loi de Poisson de parametre `λ = T·p`, et le gagnant touche `J/(1+X)`. Or :
//
//     E[1/(1+X)]  =  (1 − e^(−λ)) / λ
//
// une forme fermee agreable qui evite toute simulation. A λ = 2, elle vaut 0,43 :
// une cagnotte annoncee a 100 millions en rapporte 43 en moyenne a qui la
// decroche.

import { probaRang } from './cotes';
import type { Format } from './formats';

export interface Gain {
  /** Numeros principaux trouves. */
  principaux: number;
  /** Complementaires trouves. */
  complementaires: number;
  /** Montant fixe en euros. Ignore pour le rang du gros lot. */
  montant: number;
}

export interface ParametresEsperance {
  format: Format;
  /** Cagnotte annoncee, en euros. */
  cagnotte: number;
  /** Grilles vendues par les autres joueurs pour ce tirage. */
  grillesVendues: number;
  /** Gains fixes des rangs inferieurs. */
  gainsFixes: Gain[];
  /** Prix d'une grille. Par defaut celui du format. */
  prixGrille?: number;
}

export interface Esperance {
  /** Apport moyen des rangs a gain fixe. */
  gainsFixes: number;
  /** Apport moyen du gros lot, apres partage. */
  grosLot: number;
  /** Somme des deux, avant le prix de la grille. */
  retourMoyen: number;
  /** Retour moyen moins le prix de la grille. Negatif dans la vraie vie. */
  esperance: number;
  /** Part du prix qui revient au joueur, en pourcentage. */
  tauxDeRetour: number;
  /** Nombre moyen d'autres gagnants du gros lot. */
  lambda: number;
  /** Fraction de la cagnotte que touche effectivement un gagnant. */
  partMoyenne: number;
  /** Cagnotte a partir de laquelle l'esperance deviendrait positive, si elle existe. */
  cagnotteDEquilibre: number | null;
}

/** E[1/(1+X)] pour X ~ Poisson(λ). Forme fermee, stable pour λ proche de 0. */
/*
 * @id     lotterie.esperance.partAttendue
 * @do     calculer_part_apres_partage
 * @role   donnee
 * @layer  core
 * @human  Fraction moyenne du gros lot qu'on touche quand X autres gagnants suivent une loi de Poisson(λ).
 */
export function partAttendue(lambda: number): number {
  if (lambda <= 0) return 1;
  if (lambda < 1e-8) return 1 - lambda / 2;   // developpement limite
  return (1 - Math.exp(-lambda)) / lambda;
}

/*
 * @id     lotterie.esperance.calculerEsperance
 * @do     calculer_esperance
 * @role   donnee
 * @layer  core
 * @human  Espérance complète d'une grille : gains fixes, gros lot après partage, taux de retour et cagnotte d'équilibre.
 */
export function calculerEsperance(p: ParametresEsperance): Esperance {
  const prix = p.prixGrille ?? p.format.prixGrille;
  const rangGrosLot = p.format.rangs[0]!;
  const pGrosLot = probaRang(p.format, rangGrosLot.principaux, rangGrosLot.complementaires);

  const gainsFixes = p.gainsFixes.reduce(
    (s, g) => s + probaRang(p.format, g.principaux, g.complementaires) * g.montant,
    0,
  );

  const lambda = p.grillesVendues * pGrosLot;
  const part = partAttendue(lambda);
  const grosLot = pGrosLot * p.cagnotte * part;
  const retour = gainsFixes + grosLot;

  // A quelle cagnotte l'esperance s'annulerait-elle, si l'affluence ne bougeait
  // pas ? Elle bouge, en pratique — d'ou la mise en garde cote interface.
  const parEuroDeCagnotte = pGrosLot * part;
  const manque = prix - gainsFixes;
  const equilibre = parEuroDeCagnotte > 0 ? manque / parEuroDeCagnotte : null;

  return {
    gainsFixes,
    grosLot,
    retourMoyen: retour,
    esperance: retour - prix,
    tauxDeRetour: (retour / prix) * 100,
    lambda,
    partMoyenne: part,
    cagnotteDEquilibre: equilibre !== null && equilibre > 0 ? equilibre : null,
  };
}

/**
 * Combien de grilles il faudrait acheter pour avoir une chance sur deux de
 * decrocher le gros lot au moins une fois — sur un seul tirage.
 *
 * Sert a rendre le chiffre tangible : sur EuroMillions il depasse le PIB.
 */
/*
 * @id     lotterie.esperance.grillesPourUneChanceSurDeux
 * @do     compter_grilles_pour_moitie
 * @role   donnee
 * @layer  core
 * @human  Combien de grilles il faudrait jouer pour une chance sur deux de décrocher le gros lot sur un tirage.
 */
export function grillesPourUneChanceSurDeux(format: Format): number {
  const r = format.rangs[0]!;
  const p = probaRang(format, r.principaux, r.complementaires);
  return Math.log(0.5) / Math.log(1 - p);
}

/**
 * Combien de tirages il faudrait jouer, une grille a chaque fois, pour
 * atteindre une chance sur deux. Traduit en annees par l'appelant.
 */
/*
 * @id     lotterie.esperance.tiragesPourUneChanceSurDeux
 * @do     compter_tirages_pour_moitie
 * @role   donnee
 * @layer  core
 * @human  Combien de tirages, une grille à chaque fois, pour atteindre une chance sur deux — traduit en années par l'appelant.
 */
export function tiragesPourUneChanceSurDeux(format: Format): number {
  return grillesPourUneChanceSurDeux(format);
}
