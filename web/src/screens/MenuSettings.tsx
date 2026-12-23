import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createMenuItem,
  deleteMenuItem,
  listMenuItems,
  updateMenuItem,
  type MenuItem,
} from '../lib/apiClient';

/** Pengaturan menu: daftar item, form tambah/ubah, toggle soldOut (khusus F2). */
export function MenuSettings() {
  const { t } = useTranslation();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    loadItems();
  }, []);

  const loadItems = async () => {
    setLoading(true);
    try {
      const response = await listMenuItems();
      setItems(response.data);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const priceNum = Number(price);
    if (!name || !Number.isFinite(priceNum)) {
      setError(t('menu.error.invalidInput'));
      return;
    }

    try {
      if (editingId) {
        await updateMenuItem(editingId, {
          name,
          price: priceNum,
          description: description || null,
        });
      } else {
        await createMenuItem({ name, price: priceNum, description: description || null });
      }
      resetForm();
      await loadItems();
    } catch (err: unknown) {
      setError((err as Error).message);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPrice('');
    setDescription('');
  };

  const editItem = (item: MenuItem) => {
    setEditingId(item.id);
    setName(item.name);
    setPrice(String(item.price));
    setDescription(item.description ?? '');
  };

  const toggleSoldOut = async (item: MenuItem) => {
    setError(null);
    try {
      await updateMenuItem(item.id, { soldOut: !item.soldOut });
      await loadItems();
    } catch (err: unknown) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm(t('menu.confirmDelete'))) return;
    setError(null);
    try {
      await deleteMenuItem(id);
      await loadItems();
    } catch (err: unknown) {
      setError((err as Error).message);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t('menu.title')}</h1>
          <p className="text-stone-600">{t('menu.subtitle')}</p>
        </div>

        {!editingId && (
          <button
            onClick={resetForm}
            className="rounded-lg bg-stone-100 px-4 py-2 text-sm text-stone-700 hover:bg-stone-200"
          >
            {t('menu.newItem')}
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
          {editingId ? t('menu.editItem') : t('menu.addItem')}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700">{t('menu.name')}</label>
            <input
              required
              className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">{t('menu.price')}</label>
            <input
              required
              type="number"
              min="0"
              className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-sm font-medium text-stone-700">
              {t('menu.description')}
            </label>
            <input
              className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700"
          >
            {editingId ? t('menu.save') : t('menu.create')}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg bg-stone-100 px-4 py-2 text-sm text-stone-700 hover:bg-stone-200"
            >
              {t('menu.cancel')}
            </button>
          )}
        </div>
      </form>

      {/* Daftar item */}
      <div className="rounded-xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stone-200">
              <th className="text-left px-4 py-3 text-stone-500 font-medium">{t('menu.name')}</th>
              <th className="text-right px-4 py-3 text-stone-500 font-medium">{t('menu.price')}</th>
              <th className="px-4 py-3 text-stone-500 font-medium">{t('menu.status')}</th>
              <th className="text-right px-4 py-3 text-stone-500 font-medium">
                {t('menu.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                  {t('menu.loading')}
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                  {t('menu.empty')}
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="border-b border-stone-100">
                  <td className="px-4 py-3">
                    <div className="font-medium">{item.name}</div>
                    {item.description && (
                      <div className="text-xs text-stone-500">{item.description}</div>
                    )}
                  </td>
                  <td className="text-right px-4 py-3 font-medium">
                    Rp {item.price.toLocaleString('id-ID')}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => toggleSoldOut(item)}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                        item.soldOut
                          ? 'bg-red-100 text-red-700 hover:bg-red-200'
                          : 'bg-green-100 text-green-700 hover:bg-green-200'
                      }`}
                    >
                      {item.soldOut ? t('menu.soldOut') : t('menu.available')}
                    </button>
                  </td>
                  <td className="text-right px-4 py-3">
                    <button
                      onClick={() => editItem(item)}
                      className="mr-2 text-brand-600 hover:underline text-sm"
                    >
                      {t('menu.edit')}
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="text-red-600 hover:underline text-sm"
                    >
                      {t('menu.delete')}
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
