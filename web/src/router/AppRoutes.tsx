import { Route, Routes, Navigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { Landing } from '../screens/Landing';
import { NotFound } from '../screens/NotFound';
import { Login } from '../screens/Login';
import { MenuSettings } from '../screens/MenuSettings';
import { StaffSettings } from '../screens/StaffSettings';

/**
 * Daftar rute F2.
 * - `/login` publik.
 * - `/menu` dan `/staff` memerlukan autentikasi (dicek oleh backend via API).
 * F3+ akan mengganti ini dengan rute yang dibangun dari `screens` pada
 * `GET /api/config`.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/login" replace />} />
        <Route path="login" element={<Login />} />
        <Route path="menu" element={<MenuSettings />} />
        <Route path="staff" element={<StaffSettings />} />
        <Route path="landing" element={<Landing />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
