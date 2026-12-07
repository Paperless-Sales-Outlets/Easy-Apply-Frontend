import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enTranslation from './locales/en.json';
import siTranslation from './locales/si.json';
import taTranslation from './locales/ta.json';

const resources = {
  en: { translation: enTranslation },
  si: { translation: siTranslation },
  ta: { translation: taTranslation }
};

const LANG_STORAGE_KEY = 'easyapply_lang';

const getInitialLanguage = () => {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && ['en', 'si', 'ta'].includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: getInitialLanguage(),
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false // React already escapes by default
    }
  });

i18n.on('languageChanged', (lng) => {
  try {
    if (lng) localStorage.setItem(LANG_STORAGE_KEY, lng);
  } catch {
    // ignore storage errors
  }
});

export default i18n;
