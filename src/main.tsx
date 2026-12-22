import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/common/AppErrorBoundary';
import { applyDisplaySettingsToDom, getDisplaySettings } from './utils/displaySettings';
import './index.css';

// Terapkan preferensi tema (Day/Night) & mode perangkat sebelum render pertama
applyDisplaySettingsToDom(getDisplaySettings());

// Pastikan error tak terduga di iOS Safari tidak menyisakan log tak terbaca
window.addEventListener('error', (event) => {
  try {
    console.warn('Global runtime error:', event.message || event.error);
  } catch {
    // Ignore
  }
});

window.addEventListener('unhandledrejection', (event) => {
  try {
    console.warn('Unhandled promise rejection:', event.reason);
  } catch {
    // Ignore
  }
});

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </StrictMode>
  );
}
