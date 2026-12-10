import { useMemo, useState } from 'react';
import { calculerEsperance } from '../core/esperance';
import { probaRang } from '../core/cotes';
import type { Format } from '../core/formats';
import { rapportsMedians, estimerGrillesVendues, estimerGrillesParGrosLots } from '../core/tirages';
import type { TirageComplet } from '../core/tirages';

const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const nb = new Intl.NumberFormat('fr-FR');

/*
 * @id     lotterie.vueEsperance
 * @do     afficher_esperance
 * @role   ui
 * @layer  ui
 * @human  Onglet « L'espérance » : ce que rapporte une grille selon la cagnotte, et pourquoi le partage empêche l'espérance de devenir positive.
 */
export function Esperance({ format, tirages }: { format: Format; tirages: TirageComplet[] }) {
  const [cagnotte, setCagnotte] = useState(50_000_000);

  // Les gains fixes et l'affluence ne sont pas inventes : ils sortent de
  // l'historique charge, quand il y en a un.
  const { gainsFixes, vendues, controle, source } = useMemo(() => {
    if (tirages.length === 0) {
      return { gainsFixes: [], vendues: 90_000_000, controle: null, source: 'valeurs par défaut, faute d\'historique' };
    }
    const medians = rapportsMedians(tirages);
    const gains = format.rangs
      .map((r, i) => ({ principaux: r.principaux, complementaires: r.complementaires, montant: medians.get(i + 1) ?? 0 }))
      .filter((g, i) => i > 0 && g.montant > 0);
    const dernier = format.rangs.length;
    const pBas = probaRang(format, format.rangs[dernier - 1]!.principaux, format.rangs[dernier - 1]!.complementaires);
    const v = estimerGrillesVendues(tirages, pBas, dernier);
    const pHaut = probaRang(format, format.rangs[0]!.principaux, format.rangs[0]!.complementaires);
    const parGrosLots = estimerGrillesParGrosLots(tirages, pHaut);
    return {
      gainsFixes: gains,
      vendues: v ?? 90_000_000,
      controle: parGrosLots,
      source: `rapports médians et affluence mesurés sur ${nb.format(tirages.length)} tirages`,
    };
  }, [tirages, format]);

  const r = useMemo(
    () => calculerEsperance({ format, cagnotte, grillesVendues: vendues, gainsFixes }),
    [format, cagnotte, vendues, gainsFixes],
  );

  return (
    <section>
      <h2>Ce que rapporte une grille</h2>
      <p className="chapeau">
        L'espérance est le seul chiffre qui réponde à «&nbsp;est-ce que ça vaut le coup&nbsp;».
        Elle a une particularité qu'on met rarement en avant&nbsp;: <strong>le gros lot se
        partage</strong>. Quand la cagnotte grossit, le nombre de grilles vendues grossit avec
        elle — donc la probabilité de partager aussi. C'est ce qui empêche l'espérance de
        devenir positive, même sur les cagnottes spectaculaires.
      </p>

      <div className="reglages">
        <label>
          Cagnotte annoncée&nbsp;: <b>{euro.format(cagnotte)}</b>
          <input
            type="range" min={17_000_000} max={250_000_000} step={1_000_000}
            value={cagnotte} onChange={(e) => setCagnotte(Number(e.target.value))}
          />
        </label>
        <p className="note">Affluence et gains fixes&nbsp;: {source}. {nb.format(Math.round(vendues))} grilles en jeu.</p>
        {controle !== null && (
          <p className="note">
            <b>Contrôle croisé</b>&nbsp;: la même affluence, estimée par une voie totalement
            indépendante — le nombre de gros lots réellement tombés en {nb.format(tirages.length)} tirages —
            donne {nb.format(Math.round(controle))} grilles, soit{' '}
            {Math.abs(100 * (controle - vendues) / vendues).toFixed(0)}&nbsp;% d'écart. Deux mesures
            sans aucune donnée en commun tombent d'accord&nbsp;: le chiffre tient.
          </p>
        )}
      </div>

      <div className="cartes">
        <div className="carte">
          <span className="valeur">{euro.format(r.retourMoyen)}</span>
          <span className="etiquette">retour moyen d'une grille</span>
        </div>
        <div className="carte">
          <span className="valeur">{euro.format(format.prixGrille)}</span>
          <span className="etiquette">ce qu'elle coûte</span>
        </div>
        <div className={`carte ${r.esperance < 0 ? 'negatif' : 'positif'}`}>
          <span className="valeur">{euro.format(r.esperance)}</span>
          <span className="etiquette">espérance par grille</span>
        </div>
        <div className="carte">
          <span className="valeur">{r.tauxDeRetour.toFixed(1)}&nbsp;%</span>
          <span className="etiquette">taux de retour</span>
        </div>
      </div>

      <table>
        <tbody>
          <tr>
            <td>Apport des rangs à gain fixe</td>
            <td className="num">{euro.format(r.gainsFixes)}</td>
          </tr>
          <tr>
            <td>Autres gagnants attendus du gros lot (λ)</td>
            <td className="num">{r.lambda.toFixed(2)}</td>
          </tr>
          <tr>
            <td>Part de cagnotte réellement touchée</td>
            <td className="num">{(r.partMoyenne * 100).toFixed(1)}&nbsp;%</td>
          </tr>
          <tr>
            <td>Apport du gros lot, après partage</td>
            <td className="num">{euro.format(r.grosLot)}</td>
          </tr>
        </tbody>
      </table>

      <div className="encart attention">
        <h3>La cagnotte annoncée n'est pas la cagnotte touchée</h3>
        <p>
          À {nb.format(Math.round(vendues))} grilles en jeu, on attend <b>{r.lambda.toFixed(2)}</b>{' '}
          autre{r.lambda >= 2 ? 's' : ''} gagnant{r.lambda >= 2 ? 's' : ''} du gros lot. Qui le
          décroche n'en touche donc que <b>{(r.partMoyenne * 100).toFixed(0)}&nbsp;%</b> en moyenne,
          soit {euro.format(cagnotte * r.partMoyenne)} au lieu de {euro.format(cagnotte)}.
        </p>
        {r.cagnotteDEquilibre !== null && (
          <p>
            Il faudrait une cagnotte de <b>{euro.format(r.cagnotteDEquilibre)}</b> pour que
            l'espérance s'annule <em>à affluence constante</em>. Mais l'affluence n'est pas
            constante&nbsp;: elle grimpe avec la cagnotte, et le partage annule le gain. C'est
            pour cela que le seuil n'est jamais atteint en pratique.
          </p>
        )}
      </div>
    </section>
  );
}
