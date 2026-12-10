/*
 * @id     lotterie.combinatoire
 * @do     calculer_combinatoire_exacte
 * @role   donnee
 * @layer  core
 * @human  Combinatoire en arithmétique entière : coefficients binomiaux et nombre de grilles, sans la moindre erreur d'arrondi.
 */
// Combinatoire exacte.
//
// Les cotes d'une loterie sont des rapports de coefficients binomiaux, et ces
// coefficients depassent vite ce qu'un flottant represente sans erreur :
// C(50,5) passe, mais un produit de quatre coefficients au numerateur ne passe
// plus. On calcule donc en `bigint` — exact par construction — et on ne
// convertit en nombre qu'au moment de faire le rapport final, une seule fois,
// avec une mise a l'echelle qui garde quinze chiffres significatifs.
//
// Une loterie se vend sur ses cotes. Les afficher fausses au dernier chiffre
// serait deja une facon de mentir.

/** Coefficient binomial exact. Renvoie 0n si k est hors de [0, n]. */
/*
 * @id     lotterie.combinatoire.binom
 * @do     calculer_coefficient_binomial
 * @role   donnee
 * @layer  core
 * @human  Coefficient binomial C(n,k) en bigint ; renvoie 0 si k est hors de [0, n].
 */
export function binom(n: number, k: number): bigint {
  if (!Number.isInteger(n) || !Number.isInteger(k)) throw new Error('binom attend des entiers');
  if (k < 0 || n < 0 || k > n) return 0n;
  const kk = Math.min(k, n - k);
  let r = 1n;
  for (let i = 0n; i < BigInt(kk); i++) {
    r = (r * (BigInt(n) - i)) / (i + 1n);
  }
  return r;
}

const SUR: bigint = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * Rapport de deux entiers exacts, ramene a un nombre flottant.
 *
 * `Number(a) / Number(b)` perdrait la precision des l'instant ou l'un des deux
 * depasse 2^53 ; on divise donc a l'echelle avant de convertir.
 *
 * L'echelle vaut 10^30 et non 10^18 : la division entiere tronque, donc elle
 * fixe le nombre de chiffres significatifs du resultat. A 10^18, une
 * probabilite de l'ordre de 10^-9 n'en gardait que dix — moins qu'un flottant
 * n'en sait porter. A 10^30 on en garde seize, soit toute la precision
 * disponible, et la conversion `BigInt` vers `Number` arrondit correctement.
 */
/*
 * @id     lotterie.combinatoire.rapport
 * @do     diviser_entiers_exacts
 * @role   donnee
 * @layer  core
 * @human  Ramène le rapport de deux entiers exacts en flottant en gardant seize chiffres significatifs.
 */
export function rapport(numerateur: bigint, denominateur: bigint): number {
  if (denominateur === 0n) throw new Error('division par zero');
  if (numerateur === 0n) return 0;
  // Quand les deux tiennent dans un entier sur exactement, la division
  // flottante directe est deja exacte au dernier bit.
  if (numerateur <= SUR && denominateur <= SUR) return Number(numerateur) / Number(denominateur);
  const ECHELLE = 10n ** 30n;
  return Number((numerateur * ECHELLE) / denominateur) / 1e30;
}

/** Nombre total de grilles distinctes d'un format « k parmi n ». */
/*
 * @id     lotterie.combinatoire.nombreDeGrilles
 * @do     compter_grilles
 * @role   donnee
 * @layer  core
 * @human  Nombre total de grilles distinctes d'un format « k parmi n ».
 */
export function nombreDeGrilles(n: number, k: number): bigint {
  return binom(n, k);
}
