import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { login } from '../lib/apiClient';

/** Layar masuk. Email dibandingkan tanpa peduli huruf besar/kecil di server. */
export function Login() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      navigate('/menu', { replace: true });
    } catch (err: unknown) {
      const e = err as { status?: number; code?: string; message?: string };
      if (e.status === 403 && e.code === 'STAFF_INACTIVE') {
        setError(t('login.error.inactive'));
      } else if (e.status === 429) {
        setError(t('login.error.rateLimited'));
      } else {
        setError(t('login.error.invalidCredentials'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLanguageChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    void i18n.changeLanguage(event.target.value);
  };

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
      <h1 className="mb-6 text-2xl font-semibold text-center">{t('login.title')}</h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-stone-700">
            {t('login.email')}
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-stone-700">
            {t('login.password')}
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {loading ? t('login.loggingIn') : t('login.login')}
        </button>
      </form>

      <div className="mt-6 flex items-center justify-between text-sm text-stone-500">
        <label className="flex items-center gap-2 cursor-pointer">
          <select
            value={i18n.language}
            onChange={handleLanguageChange}
            className="rounded-lg border border-stone-300 px-2 py-1 text-stone-700 focus:ring-2 focus:ring-brand-500"
          >
            <option value="id">Bahasa Indonesia</option>
            <option value="en">English</option>
          </select>
        </label>
        <Link to="/" className="hover:text-brand-600">
          ← {t('login.back')}
        </Link>
      </div>
    </section>
  );
}
