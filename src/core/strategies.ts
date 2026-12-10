/*
 * @id     lotterie.strategies
 * @do     classer_numeros_par_strategie
 * @role   rule
 * @layer  core
 * @human  Classe les numéros selon chaque statistique de l'historique (chauds, froids, retard, affinités…) — classements réels, pouvoir prédictif nul.
 */
// Les strategies de selection.
//
// Ce module classe les numeros selon toutes les statistiques qu'on peut tirer
// d'un historique — les chauds, les froids, ceux qui se font attendre, ceux qui
// s'accompagnent souvent — et compose une grille a partir du classement.
//
// Les classements sont **reels** : les frequences existent, les retards
// existent, les affinites entre numeros existent. Ce qui n'existe pas, c'est
// leur pouvoir de prediction, et c'est `backtest.ts` qui le mesure plutot que
// de l'affirmer. On peut classer honnetement sans promettre quoi que ce soit.
//
// Une seule de ces strategies agit sur quelque chose de reel, et ce n'est pas
// sur la probabilite de gagner : `peu-joue` ne change pas vos chances, elle
// change le nombre de gens avec qui vous partageriez.

import type { Format } from './formats';
import type { Tirage } from './equite';

export type StrategieId = 'chauds' | 'froids' | 'retard' | 'affinites' | 'hasard' | 'peu-joue';

export interface Strategie {
  id: StrategieId;
  nom: string;
  /** Ce que la strategie prétend faire, dans les mots de qui y croit. */
  promesse: string;
  /** Ce qu'elle fait reellement. */
  realite: string;
}

export const STRATEGIES: Strategie[] = [
  {
    id: 'chauds',
    nom: 'Les numéros chauds',
    promesse: 'Ceux qui sortent le plus doivent continuer : la machine les favorise.',
    realite: 'Classe par nombre de sorties. Les écarts observés sont ceux qu\'une urne équitable produit — voir l\'onglet « historique ».',
  },
  {
    id: 'froids',
    nom: 'Les numéros froids',
    promesse: 'Ceux qui sortent le moins doivent rattraper leur retard.',
    realite: 'Classe par nombre de sorties croissant. L\'exact contraire de la stratégie précédente, et censé marcher pour la raison inverse — les deux ne peuvent pas avoir raison.',
  },
  {
    id: 'retard',
    nom: 'Les plus attendus',
    promesse: 'Un numéro absent depuis longtemps est « dû ».',
    realite: 'Classe par nombre de tirages depuis la dernière sortie. L\'attente est sans mémoire : l\'urne ne sait pas ce qu\'elle a déjà donné.',
  },
  {
    id: 'affinites',
    nom: 'Les affinités',
    promesse: 'Certains numéros sortent souvent ensemble : il faut jouer ces familles.',
    realite: 'Compte les paires, part du numéro le plus fréquent et ajoute ses meilleurs compagnons.',
  },
  {
    id: 'hasard',
    nom: 'Au hasard',
    promesse: 'Aucune. C\'est le témoin.',
    realite: 'Tire k numéros uniformément. Sert d\'étalon : toute stratégie qui ne bat pas celle-ci ne sert à rien.',
  },
  {
    id: 'peu-joue',
    nom: 'La moins partagée',
    promesse: 'Aucune sur le fait de gagner.',
    realite: 'Évite les numéros ≤ 31 et cherche une paire consécutive. Ne change pas vos chances — change ce que vous toucheriez, et c\'est mesuré.',
  },
];

export interface NumeroClasse {
  numero: number;
  /** Valeur brute du critere : sorties, retard, ou compte de paires. */
  score: number;
  /** Ce que le score veut dire, pour l'affichage. */
  unite: string;
}

interface Urne { tires: number; parmi: number }

/*
 * @id     lotterie.strategies.urneDe
 * @do     resoudre_urne
 * @role   rule
 * @layer  core
 * @human  Renvoie la spécification d'urne (principale ou annexe) d'un format.
 */
function urneDe(format: Format, laquelle: 'principaux' | 'complementaires'): Urne | null {
  return laquelle === 'principaux' ? format.principaux : format.complementaires;
}

/*
 * @id     lotterie.strategies.numerosDe
 * @do     extraire_numeros_tirage
 * @role   rule
 * @layer  core
 * @human  Extrait les numéros d'une urne (principale ou annexe) d'un tirage.
 */
function numerosDe(t: Tirage, laquelle: 'principaux' | 'complementaires'): number[] {
  return laquelle === 'principaux' ? t.principaux : t.complementaires;
}

/**
 * Classe les numeros d'une urne selon une strategie.
 *
 * `tirages` est ordonne du plus recent au plus ancien, comme les fichiers FDJ.
 */
/*
 * @id     lotterie.strategies.classerNumeros
 * @do     classer_numeros
 * @role   rule
 * @layer  core
 * @human  Classe les numéros d'une urne selon la stratégie choisie (chauds, froids, retard, affinités, hasard, peu-joué).
 */
export function classerNumeros(
  tirages: Tirage[],
  format: Format,
  laquelle: 'principaux' | 'complementaires',
  strategie: StrategieId,
  alea: () => number = Math.random,
): NumeroClasse[] {
  const urne = urneDe(format, laquelle);
  if (!urne) return [];
  const { parmi: n } = urne;

  if (strategie === 'hasard') {
    return Array.from({ length: n }, (_, i) => ({ numero: i + 1, score: alea(), unite: '' }))
      .sort((a, b) => b.score - a.score);
  }

  if (strategie === 'peu-joue') {
    // Les numeros > 31 d'abord : ce sont ceux que les joueurs delaissent parce
    // qu'ils ne correspondent a aucun jour du mois.
    return Array.from({ length: n }, (_, i) => i + 1)
      .map((numero) => ({ numero, score: numero > 31 ? 1 + alea() : alea() * 0.5, unite: '' }))
      .sort((a, b) => b.score - a.score);
  }

  if (strategie === 'affinites') {
    const paires = new Map<string, number>();
    const seul = new Map<number, number>();
    for (const t of tirages) {
      const v = numerosDe(t, laquelle);
      for (const x of v) seul.set(x, (seul.get(x) ?? 0) + 1);
      for (let i = 0; i < v.length; i++) {
        for (let j = i + 1; j < v.length; j++) {
          const k = `${v[i]}-${v[j]}`;
          paires.set(k, (paires.get(k) ?? 0) + 1);
        }
      }
    }
    // Point de depart : le numero le plus sorti. Puis, a chaque tour, celui qui
    // l'a le plus souvent accompagne.
    const depart = [...seul.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
    const retenus = [depart];
    const reste = new Set(Array.from({ length: n }, (_, i) => i + 1));
    reste.delete(depart);
    const scores = new Map<number, number>([[depart, seul.get(depart) ?? 0]]);
    while (retenus.length < n && reste.size > 0) {
      let meilleur = -1, meilleurScore = -1;
      for (const c of reste) {
        let s = 0;
        for (const r of retenus) {
          s += paires.get(r < c ? `${r}-${c}` : `${c}-${r}`) ?? 0;
        }
        if (s > meilleurScore) { meilleurScore = s; meilleur = c; }
      }
      if (meilleur === -1) break;
      retenus.push(meilleur);
      scores.set(meilleur, meilleurScore);
      reste.delete(meilleur);
    }
    return retenus.map((numero) => ({
      numero,
      score: scores.get(numero) ?? 0,
      unite: 'apparitions communes',
    }));
  }

  // chauds / froids : comptage de sorties.
  if (strategie === 'chauds' || strategie === 'froids') {
    const comptes = new Map<number, number>();
    for (let i = 1; i <= n; i++) comptes.set(i, 0);
    for (const t of tirages) {
      for (const v of numerosDe(t, laquelle)) comptes.set(v, (comptes.get(v) ?? 0) + 1);
    }
    const l = [...comptes.entries()].map(([numero, score]) => ({ numero, score, unite: 'sorties' }));
    l.sort((a, b) => (strategie === 'chauds' ? b.score - a.score : a.score - b.score) || a.numero - b.numero);
    return l;
  }

  // retard : tirages depuis la derniere sortie.
  const vu = new Map<number, number>();
  for (let d = 0; d < tirages.length; d++) {
    for (const v of numerosDe(tirages[d]!, laquelle)) {
      if (!vu.has(v)) vu.set(v, d);
    }
  }
  return Array.from({ length: n }, (_, i) => i + 1)
    .map((numero) => ({ numero, score: vu.get(numero) ?? tirages.length, unite: 'tirages d\'attente' }))
    .sort((a, b) => b.score - a.score || a.numero - b.numero);
}

export interface GrilleProposee {
  principaux: number[];
  complementaires: number[];
}

/** Compose une grille complete a partir du classement d'une strategie. */
/*
 * @id     lotterie.strategies.construireGrille
 * @do     construire_grille
 * @role   rule
 * @layer  core
 * @human  Compose une grille complète à partir du classement d'une stratégie.
 */
export function construireGrille(
  tirages: Tirage[],
  format: Format,
  strategie: StrategieId,
  alea: () => number = Math.random,
): GrilleProposee {
  const principaux = classerNumeros(tirages, format, 'principaux', strategie, alea)
    .slice(0, format.principaux.tires)
    .map((x) => x.numero)
    .sort((a, b) => a - b);

  let complementaires: number[] = [];
  if (format.complementaires) {
    // La strategie « peu jouee » n'a pas de sens sur l'urne annexe : elle est
    // trop petite pour qu'un seuil a 31 veuille dire quoi que ce soit.
    const s = strategie === 'peu-joue' ? 'hasard' : strategie;
    complementaires = classerNumeros(tirages, format, 'complementaires', s, alea)
      .slice(0, format.complementaires.tires)
      .map((x) => x.numero)
      .sort((a, b) => a - b);
  }

  return { principaux, complementaires };
}

/*
 * @id     lotterie.strategies.strategieParId
 * @do     resoudre_strategie
 * @role   rule
 * @layer  core
 * @human  Retrouve la définition d'une stratégie par son identifiant, ou lève si inconnu.
 */
export function strategieParId(id: StrategieId): Strategie {
  const s = STRATEGIES.find((x) => x.id === id);
  if (!s) throw new Error(`stratégie inconnue : ${id}`);
  return s;
}
