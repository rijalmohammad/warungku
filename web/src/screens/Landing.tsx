import { useTranslation } from 'react-i18next';

export function Landing() {
  const { t } = useTranslation();

  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-10">
      <h1 className="text-2xl font-semibold text-stone-900 sm:text-3xl">{t('landing.title')}</h1>
      <p className="mt-3 text-stone-600">{t('landing.body')}</p>
    </section>
  );
}
