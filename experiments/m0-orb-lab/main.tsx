import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/tokens.css';
import '../../src/styles/global.css';
import './lab.css';
import { OrbLab } from './OrbLab';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OrbLab />
  </StrictMode>,
);
