/*
 * @id     lotterie.tirages
 * @do     lire_historique_officiel
 * @role   donnee
 * @layer  domain
 * @human  Lit le CSV officiel FDJ (point-virgule, BOM, gagnants et rapports par rang) et en tire les estimations d'affluence.
 */
// Lecture de l'historique officiel.
//
// La FDJ publie ses tirages en CSV a separateur point-virgule, encodage UTF-8
// avec BOM, montants a la virgule decimale. Le fichier contient bien plus que
// les numeros : pour chaque rang, le nombre de gagnants et le rapport. C'est ce
// supplement qui rend mesurable le seul vrai levier (voir `partage.ts`) — sans
// lui, on en serait reduit a supposer comment les joueurs choisissent.

import type { Format } from './formats';
import type { Tirage } from './equite';

export interface RangObserve {
  rang: number;
  gagnantsEurope: number | null;
  gagnantsFrance: number | null;
  /** Rapport pour un gagnant, en euros. */
  rapport: number | null;
}

export interface TirageComplet extends Tirage {
  rangs: RangObserve[];
}

/**
 * Marque d'ordre des octets, en tete des fichiers FDJ.
 *
 * Construite par code plutot qu'ecrite dans la source : posee telle quelle,
 * elle y est invisible — un editeur la supprime sans qu'on le voie, et l'import
 * se met alors a echouer sur la premiere colonne sans que rien ne l'explique.
 */
const BOM = new RegExp('^' + String.fromCharCode(0xFEFF));

/** Fin de ligne, CRLF ou LF. */
const SAUT = /\r?\n/;

/** Decoupe une ligne CSV a point-virgule. Les champs FDJ ne sont pas quotes. */
/*
 * @id     lotterie.tirages.champs
 * @do     decouper_ligne_csv
 * @role   donnee
 * @layer  domain
 * @human  Découpe une ligne CSV à point-virgule (les champs FDJ ne sont pas entre guillemets).
 */
function champs(ligne: string): string[] {
  return ligne.split(';');
}

/** « 90666,10 » → 90666.1 ; « » ou « - » → null. */
/*
 * @id     lotterie.tirages.montant
 * @do     lire_montant
 * @role   donnee
 * @layer  domain
 * @human  Convertit un montant FDJ à virgule décimale en nombre, ou null si vide ou absent.
 */
function montant(v: string | undefined): number | null {
  if (!v) return null;
  const t = v.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '' || t === '-') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/*
 * @id     lotterie.tirages.entier
 * @do     lire_entier
 * @role   donnee
 * @layer  domain
 * @human  Lit un entier strict d'une cellule CSV, ou null si ce n'est pas un nombre.
 */
function entier(v: string | undefined): number | null {
  if (!v) return null;
  const t = v.trim();
  if (!/^\d+$/.test(t)) return null;
  return Number(t);
}

export interface ResultatImport {
  tirages: TirageComplet[];
  /** Lignes ecartees, avec la raison — un import silencieux est un import faux. */
  ignorees: { ligne: number; raison: string }[];
}

/**
 * Lit un CSV FDJ pour un format donne.
 *
 * Les colonnes attendues sont declarees dans le format lui-meme, donc ajouter
 * une loterie ne demande pas de toucher a ce fichier.
 */
/*
 * @id     lotterie.tirages.lireCsvFdj
 * @do     importer_csv_fdj
 * @role   donnee
 * @layer  domain
 * @human  Importe un CSV FDJ pour un format donné, tirages valides d'un côté et lignes écartées motivées de l'autre.
 */
export function lireCsvFdj(texte: string, format: Format): ResultatImport {
  const lignes = texte.replace(BOM, '').split(SAUT).filter((l) => l.trim() !== '');
  if (lignes.length < 2) return { tirages: [], ignorees: [{ ligne: 0, raison: 'fichier vide' }] };

  const entete = champs(lignes[0]!).map((c) => c.trim());
  const col = (nom: string) => entete.indexOf(nom);
  const cols = format.colonnes;
  if (!cols) throw new Error(`le format ${format.id} ne déclare pas ses colonnes CSV`);

  const iPrincipaux = cols.principaux.map(col);
  const iComplementaires = cols.complementaires.map(col);
  const iDate = col(cols.date);
  if (iPrincipaux.includes(-1) || iComplementaires.includes(-1) || iDate === -1) {
    throw new Error(
      `colonnes introuvables. Attendu : ${[...cols.principaux, ...cols.complementaires, cols.date].join(', ')}`,
    );
  }

  // Les colonnes de rangs sont reperees par motif plutot que nommees une par
  // une : la FDJ change le libelle du jeu selon le fichier.
  const rangCols = entete
    .map((nom, i) => ({ nom, i }))
    .filter(({ nom }) => /rang\d+/i.test(nom));

  const tirages: TirageComplet[] = [];
  const ignorees: ResultatImport['ignorees'] = [];

  for (let l = 1; l < lignes.length; l++) {
    const f = champs(lignes[l]!);
    const principaux = iPrincipaux.map((i) => entier(f[i]));
    const complementaires = iComplementaires.map((i) => entier(f[i]));
    if (principaux.some((v) => v === null) || complementaires.some((v) => v === null)) {
      ignorees.push({ ligne: l + 1, raison: 'numéro manquant ou non numérique' });
      continue;
    }
    const p = principaux as number[];
    const c = complementaires as number[];
    const annexe = format.complementaires;
    const horsBornes =
      p.some((v) => v < 1 || v > format.principaux.parmi) ||
      (annexe ? c.some((v) => v < 1 || v > annexe.parmi) : false);
    if (horsBornes) {
      ignorees.push({ ligne: l + 1, raison: 'numéro hors des bornes du format' });
      continue;
    }
    if (new Set(p).size !== p.length) {
      ignorees.push({ ligne: l + 1, raison: 'numéro répété dans le tirage' });
      continue;
    }

    const rangs = new Map<number, RangObserve>();
    for (const { nom, i } of rangCols) {
      const m = /rang(\d+)/i.exec(nom);
      if (!m) continue;
      const r = Number(m[1]);
      const cur = rangs.get(r) ?? { rang: r, gagnantsEurope: null, gagnantsFrance: null, rapport: null };
      if (/^rapport/i.test(nom)) cur.rapport = montant(f[i]);
      else if (/en_europe/i.test(nom)) cur.gagnantsEurope = entier(f[i]);
      else if (/en_france/i.test(nom)) cur.gagnantsFrance = entier(f[i]);
      else if (/^nombre_de_gagnant/i.test(nom)) cur.gagnantsFrance ??= entier(f[i]);
      rangs.set(r, cur);
    }

    tirages.push({
      date: (f[iDate] ?? '').trim(),
      principaux: [...p].sort((a, b) => a - b),
      complementaires: [...c].sort((a, b) => a - b),
      rangs: [...rangs.values()].sort((a, b) => a.rang - b.rang),
    });
  }

  return { tirages, ignorees };
}

/**
 * Rapport median de chaque rang, sur les tirages ou il a ete distribue.
 *
 * La mediane et non la moyenne : le rang 1 est domine par quelques cagnottes
 * geantes qui tireraient la moyenne loin de ce qu'on touche un soir ordinaire.
 */
/*
 * @id     lotterie.tirages.rapportsMedians
 * @do     calculer_rapports_medians
 * @role   donnee
 * @layer  domain
 * @human  Rapport médian de chaque rang sur les tirages où il a été distribué — la médiane pour résister aux cagnottes géantes.
 */
export function rapportsMedians(tirages: TirageComplet[]): Map<number, number> {
  const parRang = new Map<number, number[]>();
  for (const t of tirages) {
    for (const r of t.rangs) {
      if (r.rapport === null || r.rapport <= 0) continue;
      const l = parRang.get(r.rang) ?? [];
      l.push(r.rapport);
      parRang.set(r.rang, l);
    }
  }
  const out = new Map<number, number>();
  for (const [rang, vals] of parRang) {
    vals.sort((a, b) => a - b);
    const mid = Math.floor(vals.length / 2);
    out.set(rang, vals.length % 2 ? vals[mid]! : (vals[mid - 1]! + vals[mid]!) / 2);
  }
  return out;
}

/**
 * Estime le nombre de grilles vendues a partir d'un rang tres frequent.
 *
 * Le rang le plus bas est gagne par des millions de joueurs ; son nombre de
 * gagnants divise par sa probabilite donne l'ordre de grandeur des grilles en
 * jeu. C'est approximatif — les joueurs ne choisissent pas au hasard — mais
 * c'est mesure plutot qu'invente.
 */
/*
 * @id     lotterie.tirages.estimerGrillesVendues
 * @do     estimer_grilles_vendues
 * @role   donnee
 * @layer  domain
 * @human  Estime les grilles vendues à partir d'un rang très fréquent : gagnants médians divisés par sa probabilité.
 */
export function estimerGrillesVendues(
  tirages: TirageComplet[],
  probaDuRangBas: number,
  rangBas: number,
): number | null {
  const gagnants = tirages
    .map((t) => t.rangs.find((r) => r.rang === rangBas)?.gagnantsEurope)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  if (gagnants.length === 0 || probaDuRangBas <= 0) return null;
  gagnants.sort((a, b) => a - b);
  const median = gagnants[Math.floor(gagnants.length / 2)]!;
  return median / probaDuRangBas;
}

/**
 * Meme estimation, par un chemin entierement different : le nombre de gros lots
 * reellement tombes.
 *
 * Sur `D` tirages a `p` de probabilite, `D · p · grilles` gros lots sont
 * attendus ; on inverse. Cette voie ne partage aucune donnee avec la
 * precedente — un rang gagne par des millions de joueurs d'un cote, un rang
 * gagne cent fois en six ans de l'autre. Si les deux tombent d'accord,
 * l'estimation tient ; si elles divergent, c'est l'hypothese de choix uniforme
 * qui craque, et il vaut mieux le voir que l'ignorer.
 */
/*
 * @id     lotterie.tirages.estimerGrillesParGrosLots
 * @do     estimer_grilles_par_gros_lots
 * @role   donnee
 * @layer  domain
 * @human  Même estimation par une voie indépendante — le nombre de gros lots réellement tombés — pour contrôle croisé.
 */
export function estimerGrillesParGrosLots(
  tirages: TirageComplet[],
  probaDuGrosLot: number,
): number | null {
  if (tirages.length === 0 || probaDuGrosLot <= 0) return null;
  let total = 0;
  let comptes = 0;
  for (const t of tirages) {
    const r = t.rangs.find((x) => x.rang === 1);
    if (!r || r.gagnantsEurope === null) continue;
    total += r.gagnantsEurope;
    comptes++;
  }
  if (comptes === 0 || total === 0) return null;
  return total / (probaDuGrosLot * comptes);
}
