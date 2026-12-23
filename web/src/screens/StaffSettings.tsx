import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createUser, listUsers, updateUser, type Role, type User } from '../lib/apiClient';

/** Pengaturan staf: daftar, tambah, ubah, nonaktifkan (khusus OWNER). */
export function StaffSettings() {
  const { t } = useTranslation();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roles, setRoles] = useState<Role[]>(['CASHIER']);
  const [active, setActive] = useState(true);

  const ALL_ROLES: Role[] = ['OWNER', 'CASHIER', 'KITCHEN'];

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const response = await listUsers();
      setUsers(response.data);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name || !email || !password || roles.length === 0) {
      setError(t('staff.error.invalidInput'));
      return;
    }

    try {
      if (editingId) {
        await updateUser(editingId, {
          name,
          email,
          password: password || undefined,
          roles,
          active,
        });
      } else {
        await createUser({ name, email, password, roles });
      }
      resetForm();
      await loadUsers();
    } catch (err: unknown) {
      setError((err as Error).message);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setEmail('');
    setPassword('');
    setRoles(['CASHIER']);
    setActive(true);
  };

  const editUser = (user: User) => {
    setEditingId(user.id);
    setName(user.name);
    setEmail(user.email);
    setRoles([...user.roles]);
    setActive(user.active);
    setPassword(''); // password dikosongkan, artinya tidak diubah
  };

  const toggleActive = async (user: User) => {
    setError(null);
    try {
      await updateUser(user.id, { active: !user.active });
      await loadUsers();
    } catch (err: unknown) {
      setError((err as Error).message);
    }
  };

  const toggleRole = (role: Role) => {
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t('staff.title')}</h1>
          <p className="text-stone-600">{t('staff.subtitle')}</p>
        </div>

        {!editingId && (
          <button
            onClick={resetForm}
            className="rounded-lg bg-stone-100 px-4 py-2 text-sm text-stone-700 hover:bg-stone-200"
          >
            {t('staff.newStaff')}
          </button>
        )}
      </div>

      {error && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {/* Form tambah/ubah */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="text-lg font-semibold">
          {editingId ? t('staff.editStaff') : t('staff.addStaff')}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-stone-700">{t('staff.name')}</label>
            <input
              required
              className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">{t('staff.email')}</label>
            <input
              required
              type="email"
              className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">
              {t('staff.password')}
            </label>
            <input
              required={!editingId}
              type="password"
              className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {editingId && (
              <p className="mt-1 text-xs text-stone-500">{t('staff.passwordLeaveBlank')}</p>
            )}
          </div>
          <div className="sm:col-span-4">
            <label className="block text-sm font-medium text-stone-700 mb-2">
              {t('staff.roles')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ALL_ROLES.map((role) => (
                <label key={role} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roles.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                  />
                  {role === 'OWNER' && t('staff.role.owner')}
                  {role === 'CASHIER' && t('staff.role.cashier')}
                  {role === 'KITCHEN' && t('staff.role.kitchen')}
                </label>
              ))}
            </div>
          </div>
        </div>

        {editingId && (
          <div className="flex items-center gap-3">
            <input
              id="active"
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-stone-300 text-brand-600 focus:ring-brand-500"
            />
            <label htmlFor="active" className="text-sm text-stone-700">
              {t('staff.active')}
            </label>
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700"
          >
            {editingId ? t('staff.save') : t('staff.create')}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg bg-stone-100 px-4 py-2 text-sm text-stone-700 hover:bg-stone-200"
            >
              {t('staff.cancel')}
            </button>
          )}
        </div>
      </form>

      {/* Daftar staf */}
      <div className="rounded-xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stone-200">
              <th className="text-left px-4 py-3 text-stone-500 font-medium">{t('staff.name')}</th>
              <th className="text-left px-4 py-3 text-stone-500 font-medium">{t('staff.email')}</th>
              <th className="px-4 py-3 text-stone-500 font-medium">{t('staff.roles')}</th>
              <th className="text-center px-4 py-3 text-stone-500 font-medium">
                {t('staff.active')}
              </th>
              <th className="text-right px-4 py-3 text-stone-500 font-medium">
                {t('staff.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  {t('staff.loading')}
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  {t('staff.empty')}
                </td>
              </tr>
            ) : (
              users.map((user) => (
                <tr key={user.id} className="border-b border-stone-100">
                  <td className="px-4 py-3 font-medium">{user.name}</td>
                  <td className="px-4 py-3 text-stone-600">{user.email}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex gap-1">
                      {user.roles.map((role) => (
                        <span
                          key={role}
                          className="rounded-md px-2 py-0.5 text-xs bg-stone-100 text-stone-700"
                        >
                          {role === 'OWNER' && t('staff.role.owner')}
                          {role === 'CASHIER' && t('staff.role.cashier')}
                          {role === 'KITCHEN' && t('staff.role.kitchen')}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className="text-center px-4 py-3">
                    <button
                      onClick={() => toggleActive(user)}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                        user.active
                          ? 'bg-green-100 text-green-700 hover:bg-green-200'
                          : 'bg-red-100 text-red-700 hover:bg-red-200'
                      }`}
                    >
                      {user.active ? t('staff.activeLabel') : t('staff.inactiveLabel')}
                    </button>
                  </td>
                  <td className="text-right px-4 py-3">
                    <button
                      onClick={() => editUser(user)}
                      className="text-brand-600 hover:underline text-sm"
                    >
                      {t('staff.edit')}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
