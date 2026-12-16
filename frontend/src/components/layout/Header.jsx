/**
 * components/layout/Header.jsx
 * 顶部导航：Logo + 导航（含对比徽标）+ 语言切换 + 登录态
 */
import { Badge, Button, Dropdown, Space } from 'antd';
import {
  AppstoreOutlined,
  HomeOutlined,
  InfoCircleOutlined,
  LoginOutlined,
  LogoutOutlined,
  SettingOutlined,
  SwapOutlined,
  ThunderboltFilled,
  UserOutlined,
} from '@ant-design/icons';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useCompare } from '../../context/CompareContext';
import LanguageSwitch from '../common/LanguageSwitch';

const navClass = ({ isActive }) =>
  `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-blue-50 text-blue-600' : 'text-gray-600 hover:bg-gray-50 hover:text-blue-600'
  }`;

export default function Header() {
  const { t } = useTranslation();
  const { token, user, logout } = useAuth();
  const { count } = useCompare();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const userMenu = {
    items: [
      {
        key: 'admin',
        icon: <SettingOutlined />,
        label: <Link to="/admin">{t('common.nav.admin')}</Link>,
      },
      {
        type: 'divider',
      },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: t('common.nav.logout'),
        onClick: handleLogout,
      },
    ],
  };

  return (
    <header className="sticky top-0 z-40 border-b border-gray-100 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <ThunderboltFilled />
          </span>
          <span className="hidden text-base font-semibold text-gray-900 sm:block">{t('common.appName')}</span>
        </Link>

        <nav className="flex items-center gap-1">
          <NavLink to="/" end className={navClass}>
            <HomeOutlined />
            <span className="hidden md:inline">{t('common.nav.home')}</span>
          </NavLink>
          <NavLink to="/catalog" className={navClass}>
            <AppstoreOutlined />
            <span className="hidden md:inline">{t('common.nav.catalog')}</span>
          </NavLink>
          <NavLink to="/compare" className={navClass}>
            <Badge count={count} size="small" offset={[4, -2]}>
              <Space size={6}>
                <SwapOutlined />
                <span className="hidden md:inline">{t('common.nav.compare')}</span>
              </Space>
            </Badge>
          </NavLink>
          <NavLink to="/about" className={navClass}>
            <InfoCircleOutlined />
            <span className="hidden md:inline">{t('common.nav.about')}</span>
          </NavLink>
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <LanguageSwitch />
          {token ? (
            <Dropdown menu={userMenu} placement="bottomRight" trigger={['click']}>
              <Button type="text" icon={<UserOutlined />} className="!text-sm">
                <span className="hidden sm:inline">{user?.username || t('common.nav.admin')}</span>
              </Button>
            </Dropdown>
          ) : (
            <Button type="primary" icon={<LoginOutlined />} onClick={() => navigate('/login')}>
              <span className="hidden sm:inline">{t('common.nav.login')}</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
