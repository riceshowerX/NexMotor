/**
 * components/common/ProtectedRoute.jsx
 * 登录守卫：未登录访问受保护页面时重定向 /login，并记录来源地址。
 * 注意：antd 的 Spin `tip` 只在嵌套用法下生效，这里改为独立的加载文案。
 */
import { Navigate, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { token, loading } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Spin size="large" />
        <span className="text-sm text-gray-500">{t('common.loading')}</span>
      </div>
    );
  }

  if (!token) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  return children;
}
