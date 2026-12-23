import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router-dom';

export function Layout() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="flex flex-col leading-tight">
            <span className="text-lg font-semibold text-brand-700">{t('app.name')}</span>
            <span className="text-xs text-stone-500">{t('app.tagline')}</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-stone-200 px-4 py-4 text-center text-xs text-stone-500">
        {t('footer.version')}
      </footer>
    </div>
  );
}
