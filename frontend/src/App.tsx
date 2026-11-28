import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider, Spin, App as AntApp } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/auth/LoginPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import UsersPage from './pages/users/UsersPage';
import RolesPage from './pages/roles/RolesPage';
import ProductsPage from './pages/products/ProductsPage';
import SuppliersPage from './pages/suppliers/SuppliersPage';
import WarehousesPage from './pages/warehouses/WarehousesPage';
import InventoryPage from './pages/inventory/InventoryPage';
import GoodsReceiptsPage from './pages/goods-receipts/GoodsReceiptsPage';
import GoodsIssuesPage from './pages/goods-issues/GoodsIssuesPage';
import StockTransfersPage from './pages/stock-transfers/StockTransfersPage';
import StocktakesPage from './pages/stocktakes/StocktakesPage';
import StockAdjustmentsPage from './pages/stock-adjustments/StockAdjustmentsPage';
import StockMovementsPage from './pages/stock-movements/StockMovementsPage';
import BatchesPage from './pages/batches/BatchesPage';
import LocationsPage from './pages/locations/LocationsPage';
import N8nAlertsPage from './pages/n8n/N8nAlertsPage';
import FilesPage from './pages/files/FilesPage';
import PermissionsPage from './pages/permissions/PermissionsPage';
import ProfilePage from './pages/profile/ProfilePage';
import { RequireAccess } from './components/Access';
import { ROUTE_ACCESS } from './constants/permissions';

function Guard({ path, children }: { path: string; children: React.ReactNode }) {
  return <RequireAccess rule={ROUTE_ACCESS[path] ?? 'admin'}>{children}</RequireAccess>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}><Spin size="large" /></div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}><Spin size="large" /></div>;

  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route index element={<DashboardPage />} />
        <Route path="users" element={<Guard path="/users"><UsersPage /></Guard>} />
        <Route path="roles" element={<Guard path="/roles"><RolesPage /></Guard>} />
        <Route path="products" element={<Guard path="/products"><ProductsPage /></Guard>} />
        <Route path="suppliers" element={<Guard path="/suppliers"><SuppliersPage /></Guard>} />
        <Route path="warehouses" element={<Guard path="/warehouses"><WarehousesPage /></Guard>} />
        <Route path="locations" element={<Guard path="/locations"><LocationsPage /></Guard>} />
        <Route path="inventory" element={<Guard path="/inventory"><InventoryPage /></Guard>} />
        <Route path="goods-receipts" element={<Guard path="/goods-receipts"><GoodsReceiptsPage /></Guard>} />
        <Route path="goods-issues" element={<Guard path="/goods-issues"><GoodsIssuesPage /></Guard>} />
        <Route path="stock-transfers" element={<Guard path="/stock-transfers"><StockTransfersPage /></Guard>} />
        <Route path="stocktakes" element={<Guard path="/stocktakes"><StocktakesPage /></Guard>} />
        <Route path="stock-adjustments" element={<Guard path="/stock-adjustments"><StockAdjustmentsPage /></Guard>} />
        <Route path="stock-movements" element={<Guard path="/stock-movements"><StockMovementsPage /></Guard>} />
        <Route path="batches" element={<Guard path="/batches"><BatchesPage /></Guard>} />
        <Route path="n8n-alerts" element={<Guard path="/n8n-alerts"><N8nAlertsPage /></Guard>} />
        <Route path="files" element={<Guard path="/files"><FilesPage /></Guard>} />
        <Route path="permissions" element={<Guard path="/permissions"><PermissionsPage /></Guard>} />
        <Route path="profile" element={<Guard path="/profile"><ProfilePage /></Guard>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ConfigProvider locale={viVN} theme={{ token: { colorPrimary: '#1677ff', borderRadius: 6 } }}>
      <AntApp>
        <BrowserRouter>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  );
}
