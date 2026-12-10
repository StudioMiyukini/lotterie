import { useMemo, useState } from 'react';
import { analyserGrille, grillePeuJouee, EFFET_DATES, EFFET_CONSECUTIFS, PROVENANCE } from '../core/partage';
import { cotes } from '../core/cotes';
import type { Format } from '../core/formats';

const nb = new Intl.NumberFormat('fr-FR');

/*
 * @id     lotterie.vueGrille
 * @do     afficher_grille
 * @role   ui
 * @layer  ui
 * @human  Onglet « Votre grille » : compose une grille, mesure son indice de partage, et propose une grille peu jouée.
 */
export function Grille({ format }: { format: Format }) {
  const { tires: k, parmi: n } = format.principaux;
  const [choix, setChoix] = useState<number[]>([3, 7, 12, 19, 28].slice(0, k));

  const basculer = (v: number) => {
    setChoix((c) => (c.includes(v) ? c.filter((x) => x !== v) : c.length < k ? [...c, v].sort((a, b) => a - b) : c));
  };

  const complete = choix.length === k;
  const analyse = useMemo(() => (complete ? analyserGrille(choix) : null), [choix, complete]);
  const uneChanceSur = useMemo(() => cotes(format)[0]!.uneChanceSur, [format]);

  return (
    <section>
      <h2>Le seul levier qui existe</h2>
      <p className="chapeau">
        Votre grille n'a <strong>pas</strong> plus de chances de sortir qu'une autre&nbsp;: c'est
        une chance sur {nb.format(Math.round(uneChanceSur))} quoi que vous choisissiez. Mais toutes
        les grilles ne sont pas jouées autant. Les joueurs choisissent leurs numéros, et ils les
        choisissent tous de la même façon — donc une grille que peu de monde joue{' '}
        <strong>rapporte davantage</strong> le jour improbable où elle sort.
      </p>

      <div className="grille-choix">
        {Array.from({ length: n }, (_, i) => i + 1).map((v) => (
          <button
            key={v}
            className={`case ${choix.includes(v) ? 'prise' : ''} ${v <= 31 ? 'date' : ''}`}
            onClick={() => basculer(v)}
          >
            {v}
          </button>
        ))}
      </div>
      <p className="note">
        {choix.length}/{k} numéros. Les cases teintées sont ≤&nbsp;31&nbsp;: celles que les joueurs
        surchargent parce qu'elles correspondent à des jours du mois.
      </p>

      {analyse && (
        <>
          <div className="cartes">
            <div className="carte">
              <span className="valeur">1 sur {nb.format(Math.round(uneChanceSur))}</span>
              <span className="etiquette">de gagner — inchangé</span>
            </div>
            <div className={`carte ${analyse.indiceDePartage > 1.1 ? 'negatif' : analyse.indiceDePartage < 0.9 ? 'positif' : ''}`}>
              <span className="valeur">{analyse.indiceDePartage.toFixed(2)}×</span>
              <span className="etiquette">autant jouée que la moyenne</span>
            </div>
            <div className={`carte ${analyse.gainRelatif > 1.1 ? 'positif' : analyse.gainRelatif < 0.9 ? 'negatif' : ''}`}>
              <span className="valeur">{analyse.gainRelatif >= 1 ? '+' : ''}{((analyse.gainRelatif - 1) * 100).toFixed(0)}&nbsp;%</span>
              <span className="etiquette">sur le gain, à chances égales</span>
            </div>
          </div>

          <ul className="remarques">
            {analyse.remarques.map((r) => <li key={r}>{r}</li>)}
          </ul>

          <button
            className="action"
            onClick={() => setChoix(grillePeuJouee(format, Math.random))}
          >
            Proposer une grille peu jouée
          </button>
          <p className="note">
            Elle n'a <em>pas</em> plus de chances de sortir. Elle est simplement moins partagée.
          </p>
        </>
      )}

      <div className="encart">
        <h3>D'où viennent ces chiffres</h3>
        <p>
          Ils ne sont pas supposés, ils sont <strong>mesurés</strong> sur {PROVENANCE.tirages} tirages
          ({PROVENANCE.periode}) — {PROVENANCE.source}. Méthode&nbsp;: {PROVENANCE.methode}. Le rang qui
          demande les 5 numéros compte les joueurs ayant exactement la combinaison tirée&nbsp;; un rang
          très fréquent sert de témoin pour neutraliser l'affluence du soir.
        </p>

        <div className="deux-colonnes">
          <div>
            <h4>Effet «&nbsp;dates de naissance&nbsp;»</h4>
            <table className="compacte">
              <tbody>
                {EFFET_DATES.map((p) => (
                  <tr key={p.seuil}>
                    <td>{p.seuil === 1 ? '0–1' : p.seuil} numéro{p.seuil > 1 ? 's' : ''} ≤ 31</td>
                    <td className="num">{p.coefficient.toFixed(2)}×</td>
                    <td className="note">{p.tirages} tirages</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h4>Effet «&nbsp;numéros qui se suivent&nbsp;»</h4>
            <table className="compacte">
              <tbody>
                {EFFET_CONSECUTIFS.map((p) => (
                  <tr key={p.seuil}>
                    <td>{p.seuil} paire{p.seuil > 1 ? 's' : ''} consécutive{p.seuil > 1 ? 's' : ''}</td>
                    <td className="num">{p.coefficient.toFixed(2)}×</td>
                    <td className="note">{p.tirages} tirages</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="note">
          Ce qui a été <em>écarté</em>&nbsp;: la somme des numéros semblait compter — les sommes
          basses paraissaient 40&nbsp;% plus partagées — mais à nombre de numéros ≤&nbsp;31 fixé,
          l'effet disparaît entièrement. C'était l'effet «&nbsp;dates&nbsp;» déguisé. Un modèle
          ajusté sans réfléchir l'aurait gardé.
        </p>
      </div>
    </section>
  );
}
