import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installPressFeedback } from '../components/ui/pressFeedback';
import { ThemeProvider } from '../state/ThemeContext';
import { LibraryPage } from './LibraryPage';
import './index.css';

installPressFeedback();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <LibraryPage />
    </ThemeProvider>
  </StrictMode>,
);
