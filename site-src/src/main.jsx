import React from 'react';
import { createRoot } from 'react-dom/client';
import './base.css';
import { LangProvider } from './i18n/LangContext.jsx';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LangProvider>
      <App />
    </LangProvider>
  </React.StrictMode>
);
