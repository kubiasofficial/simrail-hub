import React from 'react';
import { createRoot } from 'react-dom/client';
// Pořadí globálních stylů určuje přednost pravidel se stejnou specificitou.
import '@/styles/index.css';
import '@/styles/mapDisplay.css';
import '@/styles/launcherV2.css';
import '@/styles/sharedMapMarkers.css';
import '@/styles/instrumentDisplay.css';
import '@/styles/steamAccount.css';
import '@/styles/firstLaunch.css';
import { App } from './App';
import type { SimRailHubApi } from '@/types/ipc';

declare global {
  interface Window { simrailHub?: SimRailHubApi }
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
