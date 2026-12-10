import { useMemo, useState } from 'react';
import { STRATEGIES, classerNumeros, construireGrille, strategieParId } from '../core/strategies';
import type { StrategieId } from '../core/strategies';
import { backtester, verdictBacktest } from '../core/backtest';
import type { ResultatBacktest } from '../core/backtest';
import { analyserGrille } from '../core/partage';
import { cotes } from '../core/cotes';
import type { Format } from '../core/formats';
import type { TirageComplet } from '../core/tirages';

const nb = new Intl.NumberFormat('fr-FR');
const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

/*
 * @id     lotterie.vueNumeros
 * @do     afficher_numeros
 * @role   ui
 * @layer  ui
 * @human  Onglet « Mes numéros » : classe les numéros par stratégie, en sort une grille, et rejoue chaque méthode pour montrer qu'aucune ne bat le hasard.
 */
export function Numeros({ format, tirages }: { format: Format; tirages: TirageComplet[] }) {
  const [strategie, setStrategie] = useState<StrategieId>('chauds');
  const [graine, setGraine] = useState(1);
  const [epreuves, setEpreuves] = useState<ResultatBacktest[] | null>(null);
  const [calcul, setCalcul] = useState(false);

  const assez = tirages.length >= 120;

  const classement = useMemo(
    () => (assez ? classerNumeros(tirages, format, 'principaux', strategie, alea(graine)) : []),
    [tirages, format, strategie, graine, assez],
  );
  const grille = useMemo(
    () => (assez ? construireGrille(tirages, format, strategie, alea(graine)) : null),
    [tirages, format, strategie, graine, assez],
  );
  const partage = useMemo(() => (grille ? analyserGrille(grille.principaux) : null), [grille]);
  const uneChanceSur = useMemo(() => cotes(format)[0]!.uneChanceSur, [format]);
  const def = strategieParId(strategie);

  const rejouer = () => {
    setCalcul(true);
    // Laisse le navigateur peindre l'etat « en cours » avant de bloquer une
    // seconde et demie sur les affinites.
    setTimeout(() => {
      setEpreuves(STRATEGIES.map((s) => backtester(tirages, format, s.id, { echauffement: 100, alea: alea(20260816) })));
      setCalcul(false);
    }, 30);
  };

  if (!assez) {
    return (
      <section>
        <h2>Mes numéros</h2>
        <p className="chapeau">
          Il faut au moins 120 tirages d'historique pour classer quoi que ce soit. Importez un CSV
          de la FDJ avec le bouton en haut de page.
        </p>
      </section>
    );
  }

  const mien = epreuves?.find((e) => e.strategie === strategie);

  return (
    <section>
      <h2>Mes numéros</h2>
      <p className="chapeau">
        Voici l'onglet qui classe les numéros par toutes les statistiques disponibles et vous
        en sort une grille. Les classements sont <strong>réels</strong>&nbsp;: les fréquences, les
        retards et les affinités existent bel et bien dans les {nb.format(tirages.length)} tirages.
        Ce qui n'existe pas, c'est leur pouvoir de prédiction — et plutôt que de vous demander de
        me croire, le bouton en bas de page <strong>rejoue chaque méthode sur tout
        l'historique</strong> et vous montre ce qu'elle aurait donné.
      </p>

      <div className="strategies">
        {STRATEGIES.map((s) => (
          <button
            key={s.id}
            className={`strategie ${s.id === strategie ? 'actif' : ''}`}
            onClick={() => setStrategie(s.id)}
          >
            {s.nom}
          </button>
        ))}
      </div>

      <div className="encart">
        <p><b>Ce qu'on en dit&nbsp;:</b> «&nbsp;{def.promesse}&nbsp;»</p>
        <p className="note"><b>Ce qu'elle fait&nbsp;:</b> {def.realite}</p>
      </div>

      {grille && (
        <>
          <h3>Votre grille</h3>
          <div className="tirage-propose">
            {grille.principaux.map((v) => <span key={v} className="boule">{v}</span>)}
            {grille.complementaires.map((v) => <span key={`e${v}`} className="etoile">{v}</span>)}
          </div>
          <button className="action" onClick={() => setGraine((g) => g + 1)}>Une autre</button>

          <div className="cartes">
            <div className="carte">
              <span className="valeur">1 sur {nb.format(Math.round(uneChanceSur))}</span>
              <span className="etiquette">de gagner — identique à toute autre grille</span>
            </div>
            {partage && (
              <div className={`carte ${partage.gainRelatif > 1.05 ? 'positif' : partage.gainRelatif < 0.95 ? 'negatif' : ''}`}>
                <span className="valeur">{partage.gainRelatif >= 1 ? '+' : ''}{((partage.gainRelatif - 1) * 100).toFixed(0)}&nbsp;%</span>
                <span className="etiquette">sur le gain, par le partage</span>
              </div>
            )}
            {mien && (
              <div className="carte">
                <span className="valeur">{mien.moyenneTrouves.toFixed(3)}</span>
                <span className="etiquette">bons numéros / grille, mesuré</span>
              </div>
            )}
          </div>
        </>
      )}

      <h3>Le classement complet</h3>
      <table>
        <thead>
          <tr><th>Rang</th><th>Numéro</th><th>{classement[0]?.unite || 'score'}</th></tr>
        </thead>
        <tbody>
          {classement.slice(0, 12).map((c, i) => (
            <tr key={c.numero} className={i < format.principaux.tires ? 'retenu' : ''}>
              <td>{i + 1}</td>
              <td><b>{c.numero}</b></td>
              <td className="num">{c.unite ? nb.format(Math.round(c.score)) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="encart attention">
        <h3>Est-ce que ça marche&nbsp;? La question a une réponse</h3>
        <p>
          Pour chaque tirage de l'historique, on <strong>oublie tout ce qui vient après</strong>, on
          construit la grille que la méthode aurait proposée ce jour-là avec les seules données
          alors disponibles, et on compte ce qu'elle aurait trouvé. Répété sur des centaines de
          tirages, cela donne un rendement qu'on compare à ce que la théorie prédit sans aucune
          donnée&nbsp;: <b>{((format.principaux.tires ** 2) / format.principaux.parmi).toFixed(3)}</b>{' '}
          bon numéro par grille.
        </p>
        {!epreuves && (
          <button className="action" onClick={rejouer} disabled={calcul}>
            {calcul ? 'Calcul en cours…' : `Rejouer les ${STRATEGIES.length} méthodes sur ${nb.format(tirages.length)} tirages`}
          </button>
        )}

        {epreuves && (
          <>
            <table>
              <thead>
                <tr>
                  <th>Méthode</th>
                  <th>Trouvés / grille</th>
                  <th>Écart (σ)</th>
                  <th>Misé</th>
                  <th>Gagné</th>
                </tr>
              </thead>
              <tbody>
                {epreuves.map((e) => (
                  <tr key={e.strategie} className={e.strategie === strategie ? 'retenu' : ''}>
                    <td>{strategieParId(e.strategie).nom}</td>
                    <td className="num">{e.moyenneTrouves.toFixed(3)}</td>
                    <td className="num">{e.z >= 0 ? '+' : ''}{e.z.toFixed(2)}</td>
                    <td className="num">{euro.format(e.mise)}</td>
                    <td className="num">{euro.format(e.gains)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {mien && <p>{verdictBacktest(mien)}</p>}
            <p>
              Aucune méthode ne s'écarte de la théorie de plus de deux erreurs-types — et «&nbsp;au
              hasard&nbsp;», qui ne regarde rien, se place au milieu des autres. Les écarts entre
              elles sont du bruit&nbsp;: les classer serait classer des lancers de pièce.
            </p>
            <p className="note">
              La colonne des gains est la plus parlante. À une grille par tirage sur toute la
              période, chaque méthode aurait misé {euro.format(epreuves[0]!.mise)} pour en récupérer
              entre {euro.format(Math.min(...epreuves.map((e) => e.gains)))} et{' '}
              {euro.format(Math.max(...epreuves.map((e) => e.gains)))}. Y compris la meilleure.
            </p>
          </>
        )}
      </div>

      <div className="encart">
        <h3>Ce qui change vraiment quelque chose</h3>
        <p>
          Une seule des six méthodes agit sur un phénomène réel, et ce n'est pas sur la probabilité
          de gagner&nbsp;: «&nbsp;la moins partagée&nbsp;» ne modifie pas vos chances d'un iota, elle
          réduit le nombre de gens avec qui vous partageriez. C'est mesuré sur ces mêmes tirages, et
          détaillé dans l'onglet <b>Votre grille</b>. C'est le seul levier qui existe, et il ne
          promet rien sur le fait de gagner.
        </p>
      </div>
    </section>
  );
}

/** Flux reproductible, pour qu'une même graine redonne la même grille. */
/*
 * @id     lotterie.vueNumeros.alea
 * @do     generer_flux_reproductible
 * @role   ui
 * @layer  ui
 * @human  Générateur pseudo-aléatoire graine — une même graine redonne la même grille.
 */
function alea(graine: number): () => number {
  let s = (graine * 2654435761) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
