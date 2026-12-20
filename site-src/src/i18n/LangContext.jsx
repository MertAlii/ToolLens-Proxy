import { createContext, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'toollens-site-lang';

function detectInitialLang() {
  try {
    const param = new URLSearchParams(window.location.search).get('lang');
    if (param === 'tr' || param === 'en') return param;
  } catch {
    // ignore URL parsing errors
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'tr' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  try {
    const nav = (navigator.language || '').toLowerCase();
    if (nav.startsWith('tr')) return 'tr';
  } catch {
    // ignore navigator errors
  }
  return 'en';
}

const LangContext = createContext({
  lang: 'en',
  isTr: false,
  setLang: () => {},
  toggleLang: () => {},
});

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(detectInitialLang);

  const setLang = (next) => {
    const valid = next === 'tr' ? 'tr' : 'en';
    setLangState(valid);
    try {
      localStorage.setItem(STORAGE_KEY, valid);
    } catch {
      // ignore storage errors
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('lang', valid);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
  };

  const toggleLang = () => setLang(lang === 'tr' ? 'en' : 'tr');

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'tr'
        ? 'ToolLens — Yerel MCP & Skill Güvenlik Çalışma Alanı'
        : 'ToolLens — Local-First MCP & Skill Security Workbench';
  }, [lang]);

  return (
    <LangContext.Provider value={{ lang, isTr: lang === 'tr', setLang, toggleLang }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
