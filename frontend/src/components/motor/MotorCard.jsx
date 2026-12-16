/**
 * components/motor/MotorCard.jsx
 * 列表卡片：图片 / 型号 / 关键参数 / 加入对比 / 查看详情
 */
import { useState } from 'react';
import { App, Badge, Button, Card, Tooltip } from 'antd';
import { SwapOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCompare } from '../../context/CompareContext';
import { formatMotorField } from '../../utils/format';

const KEY_FIELDS = ['power', 'rpm', 'voltage', 'efficiency'];

export default function MotorCard({ motor }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { isSelected, toggle, limit } = useCompare();
  const [imageFailed, setImageFailed] = useState(false);

  const selected = isSelected(motor.id);
  const showImage = motor.imageUrl && !imageFailed;

  const handleCompare = () => {
    const status = toggle(motor.id, motor.model);
    if (status === 'full') {
      message.warning(t('compare.maxReached', { count: limit }));
      return;
    }
    message.success(t(status === 'added' ? 'compare.added' : 'compare.removed'));
  };

  return (
    <Card
      hoverable
      className="flex h-full flex-col"
      styles={{ body: { display: 'flex', flexDirection: 'column', height: '100%', padding: 20 } }}
    >
      <Link to={`/motors/${motor.id}`} className="block">
        <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg bg-gray-50">
          {showImage ? (
            <img
              src={motor.imageUrl}
              alt={motor.model}
              className="h-full w-full object-contain"
              loading="lazy"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <img
              src="/motor-placeholder.svg"
              alt={t('detail.noImage')}
              className="h-full w-full object-contain"
              loading="lazy"
            />
          )}
        </div>
      </Link>

      <Link to={`/motors/${motor.id}`} className="mt-3 flex items-center gap-2">
        <h3 className="truncate text-lg font-semibold text-gray-900">{motor.model}</h3>
        <Badge
          count={motor.frameSize}
          style={{ backgroundColor: '#eff6ff', color: '#2563eb', boxShadow: 'none', fontSize: 12 }}
        />
        {selected ? <Badge status="processing" /> : null}
      </Link>

      {motor.description ? (
        <p className="mt-1 line-clamp-2 min-h-[40px] text-sm text-gray-500">{motor.description}</p>
      ) : (
        <p className="mt-1 min-h-[40px] text-sm text-gray-300">—</p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        {KEY_FIELDS.map((key) => (
          <div key={key} className="rounded-lg bg-gray-50 px-2 py-1.5">
            <div className="text-[11px] text-gray-500">{t(`detail.field.${key}`)}</div>
            <div className="truncate text-sm font-medium text-gray-900">{formatMotorField(motor, key)}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Link to={`/motors/${motor.id}`} className="flex-1">
          <Button type="primary" block>
            {t('common.buttons.detail')}
          </Button>
        </Link>
        <Tooltip title={t(selected ? 'detail.compare.remove' : 'common.buttons.compare')}>
          <Button
            icon={<SwapOutlined />}
            type={selected ? 'primary' : 'default'}
            ghost={selected}
            aria-pressed={selected}
            aria-label={t(selected ? 'detail.compare.remove' : 'common.buttons.compare')}
            onClick={handleCompare}
          />
        </Tooltip>
      </div>
    </Card>
  );
}
