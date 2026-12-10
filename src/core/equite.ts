/*
 * @id     lotterie.equite
 * @do     tester_equite_tirage
 * @role   donnee
 * @layer  core
 * @human  Répond à « quels numéros sortent le plus ? » par un test du chi-deux — et le test retourne la question : les écarts sont du bruit.
 */
// Ce que l'historique dit vraiment.
//
// C'est ici qu'on repond a la question qui amene tout le monde : « quels
// numeros sortent le plus ? ». La reponse honnete n'est pas une liste, c'est un
// test — et le test se retourne contre la question.
//
// Un tirage equitable produit **quand meme** des ecarts. Sur 682 tirages
// EuroMillions, chaque numero sort 68 fois en moyenne, mais l'ecart-type vaut
// pres de 8 : voir un numero a 86 sorties et un autre a 44 est exactement ce
// que le hasard fabrique. Le chi-deux mesure si l'ensemble des ecarts depasse
// ce que le hasard explique. Tant qu'il ne le depasse pas, « les numeros
// chauds » sont un motif lu dans du bruit.
//
// Le piege des comparaisons multiples est affiche au meme endroit, parce que
// c'est lui qui trompe : avec 50 numeros et une bande a 95 %, on attend deja
// deux ou trois numeros hors bande **par pur hasard**. En trouver deux ne prouve
// rien du tout.

import type { Format } from './formats';

export interface Tirage {
  date: string;
  principaux: number[];
  complementaires: number[];
}

export interface StatNumero {
  numero: number;
  sorties: number;
  attendu: number;
  /** Bornes de la bande a 95 % qu'un tirage parfaitement equitable produirait. */
  bandeBasse: number;
  bandeHaute: number;
  horsBande: boolean;
  /** Ecart en nombre d'ecarts-types. */
  ecartReduit: number;
}

export interface TestEquite {
  urne: 'principaux' | 'complementaires';
  tirages: number;
  numeros: StatNumero[];
  khiDeux: number;
  degresDeLiberte: number;
  /** Probabilite d'observer un ecart au moins aussi grand si l'urne est equitable. */
  pValeur: number;
  /** Nombre de numeros hors bande observe. */
  horsBande: number;
  /** Nombre de numeros hors bande attendu par pur hasard (5 % du total). */
  horsBandeAttendu: number;
  /** Verdict lisible. */
  verdict: string;
}

/**
 * Fonction gamma incomplete reguliere superieure Q(a, x), par serie ou fraction
 * continue selon la region. Sert a la p-valeur du chi-deux, sans dependance.
 * Numerical Recipes, §6.2.
 */
/*
 * @id     lotterie.equite.gammaQ
 * @do     calculer_gamma_incomplete
 * @role   donnee
 * @layer  core
 * @human  Fonction gamma incomplète régulière Q(a,x), par série ou fraction continue — socle de la p-valeur, sans dépendance.
 */
function gammaQ(a: number, x: number): number {
  if (x < 0 || a <= 0) throw new Error('gammaQ hors domaine');
  if (x === 0) return 1;
  const lg = lnGamma(a);
  if (x < a + 1) {
    let ap = a, somme = 1 / a, terme = somme;
    for (let i = 0; i < 1000; i++) {
      ap++; terme *= x / ap; somme += terme;
      if (Math.abs(terme) < Math.abs(somme) * 1e-15) break;
    }
    return 1 - somme * Math.exp(-x + a * Math.log(x) - lg);
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-15) break;
  }
  return h * Math.exp(-x + a * Math.log(x) - lg);
}

/** Log-gamma par l'approximation de Lanczos. */
/*
 * @id     lotterie.equite.lnGamma
 * @do     calculer_log_gamma
 * @role   donnee
 * @layer  core
 * @human  Logarithme de la fonction gamma par l'approximation de Lanczos.
 */
function lnGamma(x: number): number {
  // Ecrites sous la forme exacte qu'un flottant 64 bits stocke : la notation
  // d'origine de Numerical Recipes porte des chiffres qu'un double ne retient
  // pas, si bien que le litteral et la valeur reelle different.
  const c = [
    76.18009172947146, -86.50532032941678, 24.01409824083091,
    -1.231739572450155, 0.001208650973866179, -0.000005395239384953,
  ];
  let y = x;
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j]! / ++y;
  return -tmp + Math.log((2.5066282746310007 * ser) / x);
}

/** p-valeur du chi-deux a `df` degres de liberte. */
/*
 * @id     lotterie.equite.pValeurKhiDeux
 * @do     calculer_p_valeur
 * @role   donnee
 * @layer  core
 * @human  p-valeur d'un chi-deux à df degrés de liberté.
 */
export function pValeurKhiDeux(khiDeux: number, df: number): number {
  return gammaQ(df / 2, khiDeux / 2);
}

/**
 * Teste l'equite d'une urne.
 *
 * Le chi-deux suppose des comptages independants ; ici les `k` numeros d'un
 * meme tirage sont pris sans remise, donc legerement dependants. L'effet est
 * negligeable des que `n` depasse largement `k` (50 pour 5), et c'est le test
 * qu'emploient les regulateurs. On le dit plutot que de le cacher.
 */
/*
 * @id     lotterie.equite.testerEquite
 * @do     tester_equite_urne
 * @role   donnee
 * @layer  core
 * @human  Teste l'équité d'une urne par le chi-deux : sorties par numéro, bande à 95 %, p-valeur et verdict lisible.
 */
export function testerEquite(
  tirages: Tirage[],
  format: Format,
  urne: 'principaux' | 'complementaires',
): TestEquite {
  const spec = urne === 'principaux' ? format.principaux : format.complementaires;
  if (!spec) throw new Error('ce format n\'a pas d\'urne complémentaire');
  const { tires: k, parmi: n } = spec;
  const D = tirages.length;

  const comptes = new Map<number, number>();
  for (const t of tirages) {
    for (const v of urne === 'principaux' ? t.principaux : t.complementaires) {
      comptes.set(v, (comptes.get(v) ?? 0) + 1);
    }
  }

  const p = k / n;
  const attendu = D * p;
  const ecartType = Math.sqrt(D * p * (1 - p));
  const bandeBasse = attendu - 1.96 * ecartType;
  const bandeHaute = attendu + 1.96 * ecartType;

  const numeros: StatNumero[] = [];
  let khiDeux = 0;
  for (let i = 1; i <= n; i++) {
    const sorties = comptes.get(i) ?? 0;
    khiDeux += ((sorties - attendu) ** 2) / attendu;
    numeros.push({
      numero: i,
      sorties,
      attendu,
      bandeBasse,
      bandeHaute,
      horsBande: sorties < bandeBasse || sorties > bandeHaute,
      ecartReduit: ecartType > 0 ? (sorties - attendu) / ecartType : 0,
    });
  }

  const df = n - 1;
  const pValeur = pValeurKhiDeux(khiDeux, df);
  const horsBande = numeros.filter((x) => x.horsBande).length;

  return {
    urne,
    tirages: D,
    numeros,
    khiDeux,
    degresDeLiberte: df,
    pValeur,
    horsBande,
    horsBandeAttendu: 0.05 * n,
    verdict: verdictDe(pValeur),
  };
}

/*
 * @id     lotterie.equite.verdictDe
 * @do     formuler_verdict_equite
 * @role   donnee
 * @layer  core
 * @human  Traduit une p-valeur en verdict honnête sur l'équité du tirage.
 */
function verdictDe(p: number): string {
  if (p < 0.001) {
    return 'Écart très improbable sous l\'hypothèse d\'un tirage équitable. À vérifier sérieusement avant d\'y croire : une erreur d\'import donne le même résultat.';
  }
  if (p < 0.05) {
    return 'Écart peu probable sous l\'hypothèse d\'un tirage équitable, sans être extraordinaire. Un test sur cinq franchit ce seuil par hasard.';
  }
  return 'Rien à signaler : les écarts observés sont exactement ce qu\'un tirage équitable produit. Aucun numéro n\'est « chaud ».';
}

/**
 * Depuis combien de tirages chaque numero n'est pas sorti.
 *
 * Affiche parce que tout le monde le demande — et accompagne de ce qu'il faut
 * savoir : sous un tirage equitable, l'attente avant la prochaine sortie suit
 * une loi geometrique **sans memoire**. Un numero absent depuis 40 tirages a
 * exactement la meme chance de sortir au prochain qu'un numero sorti hier.
 */
/*
 * @id     lotterie.equite.retards
 * @do     calculer_retards
 * @role   donnee
 * @layer  core
 * @human  Depuis combien de tirages chaque numéro n'est pas sorti — sachant que l'attente est sans mémoire.
 */
export function retards(tirages: Tirage[], format: Format, urne: 'principaux' | 'complementaires'): Map<number, number> {
  const spec = urne === 'principaux' ? format.principaux : format.complementaires;
  if (!spec) throw new Error('ce format n\'a pas d\'urne complémentaire');
  const r = new Map<number, number>();
  for (let i = 1; i <= spec.parmi; i++) r.set(i, tirages.length);
  for (let d = 0; d < tirages.length; d++) {
    const t = tirages[d]!;
    for (const v of urne === 'principaux' ? t.principaux : t.complementaires) {
      if (r.get(v) === tirages.length) r.set(v, d);
    }
  }
  return r;
}

/** Attente moyenne avant qu'un numero donne ressorte, sous tirage equitable. */
/*
 * @id     lotterie.equite.attenteMoyenne
 * @do     calculer_attente_moyenne
 * @role   donnee
 * @layer  core
 * @human  Attente moyenne avant qu'un numéro donné ressorte, sous tirage équitable.
 */
export function attenteMoyenne(format: Format, urne: 'principaux' | 'complementaires'): number {
  const spec = urne === 'principaux' ? format.principaux : format.complementaires;
  if (!spec) throw new Error('ce format n\'a pas d\'urne complémentaire');
  return spec.parmi / spec.tires;
}
