import { useMemo, useState } from 'react';
import { testerEquite, retards, attenteMoyenne } from '../core/equite';
import type { Format } from '../core/formats';
import type { TirageComplet } from '../core/tirages';

const nb = new Intl.NumberFormat('fr-FR');

/*
 * @id     lotterie.vueHistorique
 * @do     afficher_historique
 * @role   ui
 * @layer  ui
 * @human  Onglet « L'historique » : le test d'équité, les sorties par numéro avec leur bande à 95 %, et le piège des comparaisons multiples.
 */
export function Historique({ format, tirages }: { format: Format; tirages: TirageComplet[] }) {
  const [urne, setUrne] = useState<'principaux' | 'complementaires'>('principaux');

  const test = useMemo(
    () => (tirages.length > 0 ? testerEquite(tirages, format, urne) : null),
    [tirages, format, urne],
  );
  const enRetard = useMemo(
    () => (tirages.length > 0 ? retards(tirages, format, urne) : null),
    [tirages, format, urne],
  );

  if (!test || !enRetard) {
    return (
      <section>
        <h2>L'historique</h2>
        <p className="chapeau">
          Aucun tirage chargé pour ce format. Importez un CSV de la FDJ avec le bouton en haut
          de page — l'historique EuroMillions est fourni d'origine.
        </p>
      </section>
    );
  }

  const max = Math.max(...test.numeros.map((n) => n.sorties));
  const chauds = [...test.numeros].sort((a, b) => b.sorties - a.sorties).slice(0, 5);
  const froids = [...test.numeros].sort((a, b) => a.sorties - b.sorties).slice(0, 5);
  const equitable = test.pValeur >= 0.05;

  return (
    <section>
      <h2>Ce que l'historique dit vraiment</h2>
      <p className="chapeau">
        Tout le monde arrive ici pour la même question&nbsp;: quels numéros sortent le plus&nbsp;?
        La réponse honnête n'est pas une liste, c'est un test — et le test se retourne
        contre la question.
      </p>

      <div className="barre">
        <label>
          Urne&nbsp;
          <select value={urne} onChange={(e) => setUrne(e.target.value as typeof urne)}>
            <option value="principaux">Numéros</option>
            {format.complementaires && <option value="complementaires">Étoiles / n° chance</option>}
          </select>
        </label>
        <span className="donnees">{nb.format(test.tirages)} tirages analysés</span>
      </div>

      <div className={`verdict ${equitable ? 'ok' : 'alerte'}`}>
        <div className="score">
          <span>χ² = {test.khiDeux.toFixed(2)}</span>
          <span>ddl = {test.degresDeLiberte}</span>
          <span>p = {test.pValeur.toFixed(4)}</span>
        </div>
        <p>{test.verdict}</p>
      </div>

      <h3>Sorties par numéro</h3>
      <p className="note">
        La bande claire est l'intervalle qu'un tirage <em>parfaitement équitable</em> produit
        19 fois sur 20 — de {test.numeros[0]!.bandeBasse.toFixed(0)} à{' '}
        {test.numeros[0]!.bandeHaute.toFixed(0)} sorties. Tout ce qui reste dedans est du bruit,
        pas un signal.
      </p>

      <div className="barres">
        {test.numeros.map((n) => (
          <div
            key={n.numero}
            className={`barre-num ${n.horsBande ? 'hors' : ''}`}
            title={`${n.numero} : ${n.sorties} sorties (attendu ${n.attendu.toFixed(1)}, écart ${n.ecartReduit.toFixed(2)} σ)`}
          >
            <div className="zone">
              <div className="tige" style={{ height: `${(n.sorties / max) * 100}%` }} />
              <div
                className="bande"
                style={{
                  bottom: `${(n.bandeBasse / max) * 100}%`,
                  height: `${((n.bandeHaute - n.bandeBasse) / max) * 100}%`,
                }}
              />
            </div>
            <span className="num">{n.numero}</span>
          </div>
        ))}
      </div>

      <div className="encart attention">
        <h3>Le piège qui trompe tout le monde</h3>
        <p>
          {test.horsBande} numéro{test.horsBande > 1 ? 's sortent' : ' sort'} de la bande —
          et un tirage parfaitement équitable en fait sortir{' '}
          <strong>{test.horsBandeAttendu.toFixed(1)} en moyenne</strong>. C'est le piège des
          comparaisons multiples&nbsp;: en testant {test.numeros.length} numéros à 5&nbsp;%,
          on en trouve toujours quelques-uns «&nbsp;anormaux&nbsp;». En trouver ne prouve rien.
        </p>
      </div>

      <div className="deux-colonnes">
        <div>
          <h3>Les plus sortis</h3>
          <ul className="liste-num">
            {chauds.map((n) => (
              <li key={n.numero}>
                <b>{n.numero}</b> — {n.sorties} sorties <span className="note">({n.ecartReduit >= 0 ? '+' : ''}{n.ecartReduit.toFixed(1)} σ)</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Les moins sortis</h3>
          <ul className="liste-num">
            {froids.map((n) => (
              <li key={n.numero}>
                <b>{n.numero}</b> — {n.sorties} sorties <span className="note">({n.ecartReduit >= 0 ? '+' : ''}{n.ecartReduit.toFixed(1)} σ)</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="encart">
        <h3>« Ce numéro n'est pas sorti depuis longtemps »</h3>
        <p>
          Un numéro sort en moyenne tous les {attenteMoyenne(format, urne)} tirages. Mais l'attente
          est <strong>sans mémoire</strong>&nbsp;: un numéro absent depuis 40 tirages a exactement
          la même chance de sortir au prochain qu'un numéro tombé hier. Il n'y a aucune dette à
          rattraper — l'urne ne sait pas ce qu'elle a déjà donné.
        </p>
        <p className="note">
          Plus grand retard actuel&nbsp;:{' '}
          {[...enRetard.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
            .map(([n, r]) => `${n} (${r} tirages)`).join(', ')}. Sa probabilité au prochain tirage
          reste {(100 * (urne === 'principaux' ? format.principaux.tires / format.principaux.parmi
            : (format.complementaires?.tires ?? 0) / (format.complementaires?.parmi ?? 1))).toFixed(1)}&nbsp;%,
          comme tous les autres.
        </p>
      </div>
    </section>
  );
}
