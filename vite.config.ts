import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Port 3012 : 3010 et 3011 sont deja tenus par last-stand (dev et statique),
// 3000-3002 par TAMR et festosh. Voir la table d'exposition du README racine.
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 3012, strictPort: true },
});
