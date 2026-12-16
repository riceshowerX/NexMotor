/**
 * components/motor/CompareBar.jsx
 * 底部悬浮对比条：显示已选型号，提供「开始对比 / 清空」。
 * 在对比页自身不渲染。
 */
import { Button, Tag } from 'antd';
import { DeleteOutlined, SwapOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCompare } from '../../context/CompareContext';

export default function CompareBar() {
  const { t } = useTranslation();
  const { items, count, clear } = useCompare();
  const navigate = useNavigate();
  const location = useLocation();

  if (count === 0 || location.pathname === '/compare') return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-blue-100 bg-white/95 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-gray-700">{t('compare.barTitle', { count })}</span>
          {items.map((item) => (
            <Tag key={item.id} color="blue" className="!m-0">
              {item.model}
            </Tag>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button size="small" icon={<DeleteOutlined />} onClick={clear}>
            {t('common.buttons.clear')}
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<SwapOutlined />}
            disabled={count < 2}
            onClick={() => navigate('/compare')}
          >
            {count < 2 ? t('compare.onlyOne') : t('common.buttons.viewCompare')}
          </Button>
        </div>
      </div>
    </div>
  );
}
