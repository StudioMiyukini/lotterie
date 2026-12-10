import { useMemo } from 'react';
import { cotes, grillesPossibles, probaGagnerQuelqueChose } from '../core/cotes';
import { grillesPourUneChanceSurDeux } from '../core/esperance';
import type { Format } from '../core/formats';

const nb = new Intl.NumberFormat('fr-FR');

/*
 * @id     lotterie.vueCotes
 * @do     afficher_cotes
 * @role   ui
 * @layer  ui
 * @human  Onglet « Les cotes » : le tableau des probabilités exactes, et ce que « une chance sur N » veut vraiment dire.
 */
export function Cotes({ format }: { format: Format }) {
  const lignes = useMemo(() => cotes(format), [format]);
  const total = useMemo(() => grillesPossibles(format), [format]);
  const pQuelqueChose = useMemo(() => probaGagnerQuelqueChose(format), [format]);
  const pourMoitie = useMemo(() => grillesPourUneChanceSurDeux(format), [format]);

  const rang1 = lignes[0]!;
  // Trois tirages par semaine pour EuroMillions depuis 2023, trois aussi pour
  // le Loto (lundi, mercredi, samedi).
  const tiragesParAn = 156;
  const annees = pourMoitie / tiragesParAn;
  // Un ordre de grandeur qui parle, et qui soit juste : l'ecriture a environ
  // 5 000 ans. La comparaison precedente rapportait ce delai a l'age de
  // l'humanite (4,5 millions d'annees) — le rapport tombait sous l'unite et la
  // phrase affichait « 0 fois l'age de l'humanite », ce qui ne veut rien dire.
  const HISTOIRE_ECRITE = 5000;
  const fois = annees / HISTOIRE_ECRITE;

  return (
    <section>
      <h2>Les cotes exactes</h2>
      <p className="chapeau">
        Ce tableau est la seule vraie réponse à «&nbsp;quelle est la probabilité du prochain
        tirage&nbsp;». Il vaut avant chaque tirage, à l'identique, depuis toujours et pour
        toujours. Les valeurs sont calculées en arithmétique entière exacte&nbsp;: aucun
        arrondi ne s'est glissé avant l'affichage.
      </p>

      <div className="cartes">
        <div className="carte">
          <span className="valeur">{nb.format(Number(total))}</span>
          <span className="etiquette">grilles distinctes</span>
        </div>
        <div className="carte">
          <span className="valeur">1 sur {nb.format(Math.round(rang1.uneChanceSur))}</span>
          <span className="etiquette">pour le gros lot</span>
        </div>
        <div className="carte">
          <span className="valeur">1 sur {(1 / pQuelqueChose).toFixed(1)}</span>
          <span className="etiquette">pour gagner quelque chose</span>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Rang</th>
            <th>Probabilité</th>
            <th>Une chance sur</th>
            <th>Grilles gagnantes</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((c) => (
            <tr key={c.rang.nom}>
              <td>{c.rang.nom}</td>
              <td className="num">{c.probabilite.toExponential(4)}</td>
              <td className="num">{nb.format(Math.round(c.uneChanceSur))}</td>
              <td className="num">{nb.format(Number(c.grillesGagnantes))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="encart">
        <h3>Ce que «&nbsp;une chance sur {nb.format(Math.round(rang1.uneChanceSur))}&nbsp;» veut dire</h3>
        <p>
          Il faudrait jouer <strong>{nb.format(Math.round(pourMoitie))} grilles</strong> pour avoir
          une chance sur deux de décrocher le gros lot une fois. À une grille par tirage, cela
          représente environ <strong>{nb.format(Math.round(annees))} ans</strong> — soit{' '}
          {fois >= 2
            ? <>à peu près <strong>{fois.toFixed(0)} fois</strong> tout ce qui s'est passé depuis
              l'invention de l'écriture</>
            : <>bien plus que tout ce qui s'est passé depuis l'invention de l'écriture</>}.
        </p>
        <p className="note">
          Un rappel utile&nbsp;: ce nombre ne bouge pas si vous jouez «&nbsp;les bons numéros&nbsp;».
          Toutes les grilles ont exactement la même probabilité, y compris 1-2-3-4-5.
        </p>
      </div>

      {format.id === 'loto-fr' && (
        <div className="encart attention">
          <h3>Les rangs du Loto ne sont pas classés par difficulté</h3>
          <p>
            Ils sont classés par gain. Trouver 2&nbsp;numéros (rang&nbsp;8) arrive près de deux fois
            plus souvent que trouver 1&nbsp;numéro + le n°&nbsp;chance (rang&nbsp;9), pourtant moins
            bien classé. Lire le numéro de rang comme une difficulté induit en erreur.
          </p>
        </div>
      )}
    </section>
  );
}
