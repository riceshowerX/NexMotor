/**
 * App.jsx
 * 路由表 + 路由级代码分割（首页/列表/详情/3D/后台分别按需加载）
 */
import { lazy, Suspense } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { Button, Result, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/common/ProtectedRoute';

const Home = lazy(() => import('./pages/Home'));
const Catalog = lazy(() => import('./pages/Catalog'));
const MotorDetail = lazy(() => import('./pages/MotorDetail'));
const Compare = lazy(() => import('./pages/Compare'));
const Viewer3D = lazy(() => import('./components/viewer3d/Viewer3D'));
const Login = lazy(() => import('./pages/Login'));
const Admin = lazy(() => import('./pages/Admin'));
const About = lazy(() => import('./pages/About'));

function PageLoading() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
      <Spin size="large" />
      <span className="text-sm text-gray-500">{t('common.loading')}</span>
    </div>
  );
}

function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Result
        status="404"
        title="404"
        subTitle={t('common.notFound')}
        extra={
          <Link to="/">
            <Button type="primary">{t('common.backHome')}</Button>
          </Link>
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/motors/:id" element={<MotorDetail />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/viewer/:id" element={<Viewer3D />} />
          <Route path="/login" element={<Login />} />
          <Route path="/about" element={<About />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <Admin />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
