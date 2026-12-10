/*
 * @id     lotterie.formats
 * @do     decrire_formats_loterie
 * @role   config
 * @layer  domain
 * @human  Décrit chaque loterie une seule fois (urnes, prix, rangs, colonnes CSV) ; tout le reste travaille sur cette description.
 */
// Les formats de loterie, decrits une seule fois.
//
// Tout le reste de l'application — cotes, esperance, test d'equite, indice de
// partage — travaille sur cette description et sur rien d'autre. Ajouter une
// loterie, c'est ajouter un objet ici : aucun calcul n'est ecrit pour une
// loterie en particulier.

export interface Rang {
  /** Numeros principaux a trouver. */
  principaux: number;
  /** Numeros complementaires a trouver (etoiles, numero chance...). */
  complementaires: number;
  /** Nom officiel du rang, tel qu'il figure sur le reglement. */
  nom: string;
}

export interface Format {
  id: string;
  nom: string;
  /** Taille du tirage principal : k parmi n. */
  principaux: { tires: number; parmi: number };
  /** Tirage complementaire, dans une urne separee. `null` s'il n'y en a pas. */
  complementaires: { tires: number; parmi: number } | null;
  /** Prix d'une grille simple, en euros. */
  prixGrille: number;
  /** Les rangs gagnants, du plus riche au plus pauvre. */
  rangs: Rang[];
  /** Ce que la source des donnees appelle chaque colonne, pour l'import CSV. */
  colonnes?: { principaux: string[]; complementaires: string[]; date: string };
}

/** EuroMillions : 5 numeros parmi 50, 2 etoiles parmi 12. */
export const EUROMILLIONS: Format = {
  id: 'euromillions',
  nom: 'EuroMillions',
  principaux: { tires: 5, parmi: 50 },
  complementaires: { tires: 2, parmi: 12 },
  prixGrille: 2.5,
  rangs: [
    { principaux: 5, complementaires: 2, nom: 'Rang 1 — 5 + 2 étoiles' },
    { principaux: 5, complementaires: 1, nom: 'Rang 2 — 5 + 1 étoile' },
    { principaux: 5, complementaires: 0, nom: 'Rang 3 — 5 numéros' },
    { principaux: 4, complementaires: 2, nom: 'Rang 4 — 4 + 2 étoiles' },
    { principaux: 4, complementaires: 1, nom: 'Rang 5 — 4 + 1 étoile' },
    { principaux: 3, complementaires: 2, nom: 'Rang 6 — 3 + 2 étoiles' },
    { principaux: 4, complementaires: 0, nom: 'Rang 7 — 4 numéros' },
    { principaux: 2, complementaires: 2, nom: 'Rang 8 — 2 + 2 étoiles' },
    { principaux: 3, complementaires: 1, nom: 'Rang 9 — 3 + 1 étoile' },
    { principaux: 3, complementaires: 0, nom: 'Rang 10 — 3 numéros' },
    { principaux: 1, complementaires: 2, nom: 'Rang 11 — 1 + 2 étoiles' },
    { principaux: 2, complementaires: 1, nom: 'Rang 12 — 2 + 1 étoile' },
    { principaux: 2, complementaires: 0, nom: 'Rang 13 — 2 numéros' },
  ],
  colonnes: {
    principaux: ['boule_1', 'boule_2', 'boule_3', 'boule_4', 'boule_5'],
    complementaires: ['etoile_1', 'etoile_2'],
    date: 'date_de_tirage',
  },
};

/** Loto français : 5 numeros parmi 49, 1 numero chance parmi 10. */
export const LOTO_FR: Format = {
  id: 'loto-fr',
  nom: 'Loto (France)',
  principaux: { tires: 5, parmi: 49 },
  complementaires: { tires: 1, parmi: 10 },
  prixGrille: 2.2,
  rangs: [
    { principaux: 5, complementaires: 1, nom: 'Rang 1 — 5 + n° chance' },
    { principaux: 5, complementaires: 0, nom: 'Rang 2 — 5 numéros' },
    { principaux: 4, complementaires: 1, nom: 'Rang 3 — 4 + n° chance' },
    { principaux: 4, complementaires: 0, nom: 'Rang 4 — 4 numéros' },
    { principaux: 3, complementaires: 1, nom: 'Rang 5 — 3 + n° chance' },
    { principaux: 3, complementaires: 0, nom: 'Rang 6 — 3 numéros' },
    { principaux: 2, complementaires: 1, nom: 'Rang 7 — 2 + n° chance' },
    { principaux: 2, complementaires: 0, nom: 'Rang 8 — 2 numéros' },
    { principaux: 1, complementaires: 1, nom: 'Rang 9 — 1 + n° chance' },
    { principaux: 0, complementaires: 1, nom: 'Rang 10 — n° chance seul' },
  ],
  colonnes: {
    principaux: ['boule_1', 'boule_2', 'boule_3', 'boule_4', 'boule_5'],
    complementaires: ['numero_chance'],
    date: 'date_de_tirage',
  },
};

export const FORMATS: Format[] = [EUROMILLIONS, LOTO_FR];

/*
 * @id     lotterie.formats.formatParId
 * @do     resoudre_format
 * @role   config
 * @layer  domain
 * @human  Retrouve un format par son identifiant, ou lève si l'identifiant est inconnu.
 */
export function formatParId(id: string): Format {
  const f = FORMATS.find((x) => x.id === id);
  if (!f) throw new Error(`format inconnu : ${id}`);
  return f;
}
