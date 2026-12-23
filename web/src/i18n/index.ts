import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import id from './id.json';

/**
 * F1 mengunci bahasa Indonesia (P1). P3 memakai `en`; sumber daya sudah
 * disiapkan agar pergantian bahasa tidak menambah dependensi baru.
 */
void i18n.use(initReactI18next).init({
  resources: {
    id: { translation: id },
    en: { translation: en },
  },
  lng: 'id',
  fallbackLng: 'id',
  interpolation: { escapeValue: false },
});

export default i18n;
