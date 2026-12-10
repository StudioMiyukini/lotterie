import { useEffect, useMemo, useState } from 'react';
import { FORMATS, EUROMILLIONS } from './core/formats';
import type { Format } from './core/formats';
import { lireCsvFdj } from './core/tirages';
import type { TirageComplet } from './core/tirages';
import { Cotes } from './ui/Cotes';
import { Historique } from './ui/Historique';
import { Esperance } from './ui/Esperance';
import { Grille } from './ui/Grille';
import { Numeros } from './ui/Numeros';

type Onglet = 'cotes' | 'historique' | 'numeros' | 'esperance' | 'grille';

const ONGLETS: { id: Onglet; titre: string; sous: string }[] = [
  { id: 'cotes', titre: 'Les cotes', sous: 'exactes, et immuables' },
  { id: 'historique', titre: 'L\'historique', sous: 'ce qu\'il dit vraiment' },
  { id: 'numeros', titre: 'Mes numéros', sous: 'le classement, et sa valeur' },
  { id: 'esperance', titre: 'L\'espérance', sous: 'ce que rapporte une grille' },
  { id: 'grille', titre: 'Votre grille', sous: 'le seul levier qui existe' },
];

/*
 * @id     lotterie.app
 * @do     orchestrer_onglets
 * @role   ui
 * @layer  ui
 * @human  Coquille de l'application : choix du format, import CSV, et bascule entre les cinq onglets (cotes, historique, numéros, espérance, grille).
 */
export function App() {
  const [format, setFormat] = useState<Format>(EUROMILLIONS);
  const [onglet, setOnglet] = useState<Onglet>('cotes');
  const [tirages, setTirages] = useState<TirageComplet[]>([]);
  const [erreurImport, setErreurImport] = useState<string | null>(null);

  // L'historique officiel est livre avec l'application : sans donnees, l'onglet
  // le plus utile serait vide, et c'est justement celui qui desamorce la
  // question des « numeros chauds ».
  useEffect(() => {
    if (format.id !== 'euromillions') { setTirages([]); return; }
    let annule = false;
    fetch(`${import.meta.env.BASE_URL}donnees/euromillions.csv`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((t) => {
        if (annule) return;
        const r = lireCsvFdj(t, format);
        setTirages(r.tirages);
        setErreurImport(null);
      })
      .catch((e: unknown) => {
        if (!annule) setErreurImport(e instanceof Error ? e.message : String(e));
      });
    return () => { annule = true; };
  }, [format]);

  const importer = (fichier: File) => {
    fichier.text().then((texte) => {
      try {
        const r = lireCsvFdj(texte, format);
        setTirages(r.tirages);
        setErreurImport(
          r.ignorees.length > 0
            ? `${r.tirages.length} tirages lus, ${r.ignorees.length} lignes écartées (${r.ignorees[0]!.raison}…)`
            : null,
        );
      } catch (e: unknown) {
        setErreurImport(e instanceof Error ? e.message : String(e));
      }
    });
  };

  const periode = useMemo(() => {
    if (tirages.length === 0) return null;
    return `${tirages[tirages.length - 1]!.date} → ${tirages[0]!.date}`;
  }, [tirages]);

  return (
    <div className="app">
      <header>
        <h1>Lotterie</h1>
        <p className="premisse">
          Un tirage est <strong>indépendant</strong> de tous les précédents. Aucun calcul,
          sur aucun historique, ne rend un numéro plus probable qu'un autre pour le prochain
          tirage — et cette application ne prétendra jamais le contraire. Ce qu'elle calcule,
          en revanche, est exact&nbsp;: les cotes réelles, ce que l'historique prouve
          (que le tirage est équitable), ce qu'une grille rapporte en moyenne, et le seul
          levier qui existe vraiment — <strong>avec combien de gens vous partageriez</strong>.
        </p>

        <div className="barre">
          <label>
            Loterie&nbsp;
            <select
              value={format.id}
              onChange={(e) => setFormat(FORMATS.find((f) => f.id === e.target.value) ?? EUROMILLIONS)}
            >
              {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
            </select>
          </label>
          <label className="fichier">
            Importer un CSV FDJ
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) importer(f); }}
            />
          </label>
          {tirages.length > 0 && (
            <span className="donnees">{tirages.length} tirages · {periode}</span>
          )}
          {erreurImport && <span className="alerte">{erreurImport}</span>}
        </div>

        <nav>
          {ONGLETS.map((o) => (
            <button
              key={o.id}
              className={o.id === onglet ? 'actif' : ''}
              onClick={() => setOnglet(o.id)}
            >
              <span className="titre">{o.titre}</span>
              <span className="sous">{o.sous}</span>
            </button>
          ))}
        </nav>
      </header>

      <main>
        {onglet === 'cotes' && <Cotes format={format} />}
        {onglet === 'historique' && <Historique format={format} tirages={tirages} />}
        {onglet === 'numeros' && <Numeros format={format} tirages={tirages} />}
        {onglet === 'esperance' && <Esperance format={format} tirages={tirages} />}
        {onglet === 'grille' && <Grille format={format} />}
      </main>

      <footer>
        Données&nbsp;: historique officiel FDJ. Les probabilités sont calculées en arithmétique
        entière exacte, pas approchées. Jouer coûte en moyenne plus que cela ne rapporte&nbsp;:
        c'est la conclusion de l'onglet «&nbsp;espérance&nbsp;», et elle ne dépend d'aucune opinion.
      </footer>
    </div>
  );
}
