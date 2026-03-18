/**
 * main.jsx
 * ─────────────────────────────────────────────────────────────────
 * React 18 entry point.
 * Renders the root <App /> component into the #root div
 * defined in index.html.
 *
 * StrictMode is enabled in development:
 *   - Highlights potential problems (e.g. deprecated APIs)
 *   - Double-invokes lifecycle methods so side-effects surface early
 *   - Has NO effect on the production build
 * ─────────────────────────────────────────────────────────────────
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

const container = document.getElementById('root');

if (!container) {
  throw new Error(
    '[UMS] Could not find #root element. Check index.html has <div id="root"></div>.'
  );
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>
);