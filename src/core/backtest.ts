/*
 * @id     lotterie.backtest
 * @do     rejouer_strategies_historique
 * @role   donnee
 * @layer  core
 * @human  Le juge de paix : rejoue chaque stratégie sur tout l'historique sans jamais regarder l'avenir, et mesure si elle bat le hasard.
 */
// Le juge de paix.
//
// Classer les numeros par frequence, par retard ou par affinite est facile, et
// n'importe quel site de loterie le fait. La question que personne ne pose est
// : est-ce que ca marche ? Elle a une reponse, et l'historique la contient.
//
// Le principe est celui d'un backtest honnete. Pour chaque tirage de
// l'historique, on **oublie tout ce qui vient apres**, on construit la grille
// que la strategie aurait proposee ce jour-la avec les seules donnees alors
// disponibles, et on compte ce qu'elle aurait trouve. Repete sur des centaines
// de tirages, cela donne un rendement moyen qu'on compare a deux etalons :
//
//   • ce qu'un tirage au hasard rapporte, mesure sur les memes tirages ;
//   • ce que la theorie predit, k²/n, sans la moindre donnee.
//
// L'ecart se lit en ecarts-types. Au-dela de deux, il faudrait s'interroger ;
// en deca, la strategie fait ce que fait une piece lancee en l'air.
//
// Aucune precaution n'est plus importante que la premiere : construire la
// grille avec des tirages posterieurs a celui qu'on teste donnerait des
// resultats spectaculaires et entierement faux. C'est l'erreur qui fait vivre
// la moitie des « methodes » vendues en ligne.

import type { Format } from './formats';
import { construireGrille, type StrategieId } from './strategies';
import type { TirageComplet } from './tirages';

export interface ResultatBacktest {
  strategie: StrategieId;
  /** Nombre de tirages effectivement testes. */
  testes: number;
  /** Numeros principaux trouves, en moyenne, par grille. */
  moyenneTrouves: number;
  /** Ce que la theorie predit sans aucune donnee : k²/n. */
  attenduTheorique: number;
  /** Ecart-type de la moyenne, pour juger si l'ecart veut dire quelque chose. */
  erreurStandard: number;
  /** Ecart a la theorie, en nombre d'erreurs standard. */
  z: number;
  /** Combien de fois la grille a trouve 0, 1, 2… numeros. */
  distribution: number[];
  /** Meilleur resultat atteint sur toute la periode. */
  meilleur: number;
  /** Mise totale, au prix d'une grille par tirage. */
  mise: number;
  /** Gains cumules, d'apres les rapports reels de chaque tirage. */
  gains: number;
}

/**
 * Variance du nombre de bons numeros, loi hypergeometrique.
 *
 * k tirages parmi n, k numeros joues : Var = k · (k/n) · (1 − k/n) · (n−k)/(n−1)
 */
/*
 * @id     lotterie.backtest.varianceTrouves
 * @do     calculer_variance_trouves
 * @role   donnee
 * @layer  core
 * @human  Variance du nombre de bons numéros sous loi hypergéométrique, pour juger si un écart veut dire quelque chose.
 */
function varianceTrouves(k: number, n: number): number {
  const p = k / n;
  return k * p * (1 - p) * ((n - k) / (n - 1));
}

/** Le rang atteint par une grille, ou null si elle ne gagne rien. */
/*
 * @id     lotterie.backtest.rangAtteint
 * @do     resoudre_rang_atteint
 * @role   donnee
 * @layer  core
 * @human  Le rang atteint par une grille selon ses bons numéros et complémentaires, ou null si elle ne gagne rien.
 */
function rangAtteint(format: Format, bons: number, bonsAnnexe: number): number | null {
  const i = format.rangs.findIndex(
    (r) => r.principaux === bons && r.complementaires === bonsAnnexe,
  );
  return i === -1 ? null : i + 1;
}

export interface OptionsBacktest {
  /**
   * Tirages d'historique exiges avant de commencer a tester. Trop peu et les
   * classements reposent sur du vide ; trop et il ne reste rien a tester.
   */
  echauffement?: number;
  alea?: () => number;
}

/**
 * Rejoue une strategie sur tout l'historique.
 *
 * `tirages` est ordonne du plus recent au plus ancien. Le tirage teste est
 * `tirages[i]`, et l'historique dont on dispose ce jour-la est `tirages[i+1..]`
 * — strictement anterieur, jamais l'inverse.
 */
/*
 * @id     lotterie.backtest.backtester
 * @do     backtester_strategie
 * @role   donnee
 * @layer  core
 * @human  Rejoue une stratégie sur tout l'historique — chaque tirage jugé avec les seules données antérieures — et en tire rendement et gains réels.
 */
export function backtester(
  tirages: TirageComplet[],
  format: Format,
  strategie: StrategieId,
  options: OptionsBacktest = {},
): ResultatBacktest {
  const echauffement = options.echauffement ?? 100;
  const alea = options.alea ?? Math.random;
  const { tires: k, parmi: n } = format.principaux;

  const distribution = new Array<number>(k + 1).fill(0);
  let total = 0;
  let testes = 0;
  let meilleur = 0;
  let gains = 0;

  for (let i = 0; i + echauffement < tirages.length; i++) {
    const cible = tirages[i]!;
    const passe = tirages.slice(i + 1);
    const grille = construireGrille(passe, format, strategie, alea);

    const bons = grille.principaux.filter((x) => cible.principaux.includes(x)).length;
    const bonsAnnexe = grille.complementaires.filter((x) => cible.complementaires.includes(x)).length;

    distribution[bons] = (distribution[bons] ?? 0) + 1;
    total += bons;
    testes++;
    if (bons > meilleur) meilleur = bons;

    const rang = rangAtteint(format, bons, bonsAnnexe);
    if (rang !== null) {
      const observe = cible.rangs.find((r) => r.rang === rang);
      if (observe?.rapport) gains += observe.rapport;
    }
  }

  const moyenne = testes > 0 ? total / testes : 0;
  const attendu = (k * k) / n;
  const erreurStandard = testes > 0 ? Math.sqrt(varianceTrouves(k, n) / testes) : 0;

  return {
    strategie,
    testes,
    moyenneTrouves: moyenne,
    attenduTheorique: attendu,
    erreurStandard,
    z: erreurStandard > 0 ? (moyenne - attendu) / erreurStandard : 0,
    distribution,
    meilleur,
    mise: testes * format.prixGrille,
    gains,
  };
}

/**
 * Verdict lisible d'un backtest.
 *
 * Le seuil est a deux erreurs standard, dans les deux sens : une strategie
 * significativement *mauvaise* serait aussi remarquable qu'une bonne, et tout
 * aussi impossible.
 */
/*
 * @id     lotterie.backtest.verdictBacktest
 * @do     formuler_verdict_backtest
 * @role   donnee
 * @layer  core
 * @human  Verdict lisible d'un backtest, seuil à deux erreurs-types dans les deux sens.
 */
export function verdictBacktest(r: ResultatBacktest): string {
  const ecart = r.moyenneTrouves - r.attenduTheorique;
  if (Math.abs(r.z) < 2) {
    return `Aucun effet. Sur ${r.testes} tirages rejoués, cette stratégie trouve ${r.moyenneTrouves.toFixed(3)} numéro par grille, contre ${r.attenduTheorique.toFixed(3)} attendu sans aucune donnée. L'écart vaut ${Math.abs(r.z).toFixed(1)} erreur-type : c'est du bruit.`;
  }
  return `Écart de ${Math.abs(r.z).toFixed(1)} erreurs-types (${ecart > 0 ? '+' : ''}${ecart.toFixed(3)} numéro par grille). Inhabituel — à vérifier avant d'y croire : un backtest qui regarde l'avenir donne exactement cette allure.`;
}
