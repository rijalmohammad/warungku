import { Route, Routes } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { Landing } from '../screens/Landing';
import { NotFound } from '../screens/NotFound';

/**
 * Daftar rute awal. F2 akan mengganti entri ini dengan rute yang dibangun
 * dari `screens` pada GET /api/config.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
