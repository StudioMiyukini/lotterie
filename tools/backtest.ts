/*
 * @id     lotterie.outilBacktest
 * @do     verifier_backtest_hors_interface
 * @role   orchestration
 * @layer  outil
 * @human  Outil CLI : rejoue chaque stratégie sur tout l'historique et affiche le verdict, pour vérifier que l'interface ne ment pas.
 */
// Rejoue chaque strategie sur tout l'historique et affiche le verdict.
//
//   npx tsx tools/backtest.ts
//
// Sert a verifier hors interface ce que l'onglet « Mes numéros » affiche : si
// les deux divergent, c'est l'interface qui ment.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EUROMILLIONS } from '../src/core/formats';
import { lireCsvFdj } from '../src/core/tirages';
import { backtester } from '../src/core/backtest';
import { STRATEGIES } from '../src/core/strategies';

const csv = readFileSync(resolve(import.meta.dirname, '..', 'public', 'donnees', 'euromillions.csv'), 'utf8');
const { tirages } = lireCsvFdj(csv, EUROMILLIONS);
console.log(`  ${tirages.length} tirages · ${tirages[tirages.length - 1]!.date} → ${tirages[0]!.date}\n`);

// Flux reproductible : un backtest qui change de resultat a chaque execution
// ne prouve rien.
let graine = 20260816;
const alea = () => { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; };

const k = EUROMILLIONS.principaux.tires, n = EUROMILLIONS.principaux.parmi;
console.log(`  Attendu par la théorie, sans aucune donnée : ${(k * k / n).toFixed(3)} bon numéro par grille\n`);
console.log('  stratégie             trouvés/grille    écart (σ)   meilleur   mise      gains');
console.log('  ' + '-'.repeat(78));

for (const s of STRATEGIES) {
  const r = backtester(tirages, EUROMILLIONS, s.id, { echauffement: 100, alea });
  console.log(
    '  ' + s.nom.padEnd(22) +
    r.moyenneTrouves.toFixed(3).padStart(8) +
    ('  ' + (r.z >= 0 ? '+' : '') + r.z.toFixed(2)).padStart(16) +
    String(r.meilleur).padStart(10) +
    (r.mise.toFixed(0) + ' €').padStart(11) +
    (r.gains.toFixed(0) + ' €').padStart(11),
  );
}
console.log('\n  Un écart au-delà de ±2 σ mériterait qu\'on s\'y arrête. En deçà, c\'est du bruit.');
