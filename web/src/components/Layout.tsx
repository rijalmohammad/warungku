import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { getConfig, type ScreenContribution } from '../lib/apiClient';

/**
 * Layout utama. Mengambil `GET /api/config` untuk mengetahui layar mana yang
 * boleh ditampilkan menurut peran staf, lalu render navigasi.
 * 401/403 diarahkan ke `/login`.
 */
export function Layout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [screens, setScreens] = useState<ScreenContribution[]>([]);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    getConfig()
      .then((config) => {
        if (mounted) setScreens(config.screens);
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        const e = err as { status?: number };
        if (e.status === 401 || e.status === 403) {
          navigate('/login', { replace: true });
        } else {
          setConfigError('Gagal memuat konfigurasi.');
        }
      });
    return () => {
      mounted = false;
    };
  }, [navigate, t]);

  const navScreens = screens.filter((s) => s.path !== '/login');

  if (configError) {
    return (
      <main className="mx-auto max-w-xl text-center py-20">
        <h1 className="text-2xl font-semibold">{t('error.genericTitle')}</h1>
        <p className="mt-2 text-stone-600">{configError}</p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700"
        >
          {t('login.login')}
        </Link>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/landing" className="flex flex-col leading-tight">
            <span className="text-lg font-semibold text-brand-700">{t('app.name')}</span>
            <span className="text-xs text-stone-500">{t('app.tagline')}</span>
          </Link>

          <nav className="flex gap-1">
            {navScreens.map((screen) => (
              <Link
                key={screen.path}
                to={screen.path}
                className="rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100 hover:text-brand-700"
              >
                {screen.navKey === 'nav.menu' && t('menu.title')}
                {screen.navKey === 'nav.staff' && t('staff.title')}
              </Link>
            ))}
            <Link
              to="/login"
              className="ml-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {t('login.login')}
            </Link>
          </nav>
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
