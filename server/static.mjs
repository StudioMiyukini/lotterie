/*
 * @id     lotterie.serveur
 * @do     servir_build_statique
 * @role   securite
 * @layer  infra
 * @human  Serveur de production : sert uniquement dist/ en lecture seule, sans remontée hors racine ni exposition des sources Vite.
 */
/**
 * Serveur statique de production. Sert `dist/` et rien d'autre.
 *
 * Pourquoi il existe : exposer le serveur de developpement Vite sur Internet
 * donnerait acces aux sources, au rechargement a chaud et a son websocket. Ce
 * fichier ne sert que le build, en lecture seule.
 *
 *   node server/static.mjs [--port 3013]
 */

import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const RACINE = resolve(import.meta.dirname, '..', 'dist');
const iPort = process.argv.indexOf('--port');
const PORT = iPort === -1 ? 3013 : Number(process.argv[iPort + 1]);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  // L'historique des tirages est servi tel quel. Sans ce type, le navigateur
  // recoit un flux binaire et l'onglet le plus utile de l'application reste
  // vide sans dire pourquoi.
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

if (!existsSync(RACINE)) {
  console.error('dist/ introuvable — lancer d\'abord : npm run build');
  process.exit(1);
}

createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  // normalize + resolve : aucune remontee hors de dist/.
  const demande = resolve(RACINE, '.' + normalize(url.pathname));
  const dansRacine = demande === RACINE || demande.startsWith(RACINE + sep);

  const fichier =
    dansRacine && existsSync(demande) && statSync(demande).isFile()
      ? demande
      : join(RACINE, 'index.html'); // repli SPA

  const type = TYPES[extname(fichier)] ?? 'application/octet-stream';
  // Les assets portent une empreinte dans leur nom : cache immuable.
  // index.html ne doit jamais etre mis en cache, sinon la mise a jour ne passe
  // pas. Le CSV n'en porte pas non plus : il est remplace a chaque publication
  // de nouveaux tirages, et un cache d'un an le figerait pour un an.
  const sansEmpreinte = fichier.endsWith('index.html') || fichier.endsWith('.csv');
  const cache = sansEmpreinte ? 'no-store' : 'public, max-age=31536000, immutable';

  res.writeHead(200, {
    'content-type': type,
    'cache-control': cache,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  });
  if (req.method === 'HEAD') return void res.end();
  createReadStream(fichier).pipe(res);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Lotterie — dist/ servi sur http://127.0.0.1:${PORT}`);
});
