/*
 * @id     lotterie
 * @do     demarrer_application
 * @role   orchestration
 * @layer  ui
 * @human  Point d'entrée : monte l'application Lotterie dans la page — l'outil honnête sur les probabilités d'une loterie.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const racine = document.getElementById('root');
if (!racine) throw new Error('#root introuvable');
createRoot(racine).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
