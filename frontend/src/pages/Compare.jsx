/**
 * pages/Compare.jsx
 * 参数对比页：最多 3 台电机，关键参数逐行并排，并标出更优的数值。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App, Button, Card, Empty, Skeleton, Space, Table, Tag } from 'antd';
import { ArrowLeftOutlined, DeleteOutlined, LinkOutlined, SwapOutlined } from '@ant-design/icons';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PageMeta from '../components/common/PageMeta';
import { fetchMotorsByIds } from '../api/motors';
import { useCompare } from '../context/CompareContext';
import { COMPARE_FIELDS } from '../utils/constants';
import { parseCompareIds } from '../utils/queryState';
import { formatMotorField } from '../utils/format';

/** 哪些参数「越大越好 / 越小越好」，用于高亮更优值 */
const BETTER = {
  power: 'max',
  efficiency: 'max',
  powerFactor: 'max',
  rpm: 'none',
  noise: 'min',
  weight: 'min',
  startingCurrent: 'min',
};

export default function Compare() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { ids, items, remove, clear, replaceAll, replaceNames } = useCompare();
  const [searchParams, setSearchParams] = useSearchParams();

  const [motors, setMotors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // 分享链接 `?ids=1,2,3`：只在首次进入时灌入对比清单
  const initialIds = useMemo(() => parseCompareIds(searchParams), []); // eslint-disable-line react-hooks/exhaustive-deps
  const hydratedRef = useRef(false);
  const idsKey = ids.join(',');

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    if (initialIds.length > 0 && initialIds.join(',') !== idsKey) {
      replaceAll(initialIds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 清单变化时回写 URL，保证地址栏随时可复制分享
  useEffect(() => {
    setSearchParams(idsKey ? { ids: idsKey } : {}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  useEffect(() => {
    if (ids.length === 0) {
      setMotors([]);
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError(null);

    fetchMotorsByIds(ids)
      .then(({ motors: found, missing }) => {
        if (!active) return;
        setMotors(found);
        replaceNames(Object.fromEntries(found.map((motor) => [motor.id, motor.model])));
        // 型号已被删除：从对比清单里静默剔除，避免整个页面报错
        if (missing.length > 0) {
          missing.forEach((id) => remove(id));
          message.info(t('compare.removed'));
        }
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [ids, remove, message, t, replaceNames]);

  const handleCopyShare = async () => {
    const url = `${window.location.origin}/compare?ids=${ids.join(',')}`;
    try {
      await navigator.clipboard.writeText(url);
      message.success(t('compare.shareCopied'));
    } catch (copyError) {
      message.warning(t('compare.shareFailed', { url }));
    }
  };

  const columns = [
    {
      title: t('compare.fieldHeader'),
      dataIndex: 'label',
      key: 'label',
      fixed: 'left',
      width: 160,
      render: (value) => <span className="text-gray-500">{value}</span>,
    },
    ...motors.map((motor) => ({
      title: (
        <div className="flex items-center justify-between gap-2">
          <Link to={`/motors/${motor.id}`} className="font-semibold text-blue-600">
            {motor.model}
          </Link>
          <Button
            size="small"
            type="text"
            danger
            icon={<DeleteOutlined />}
            aria-label={t('compare.removeColumn')}
            onClick={() => remove(motor.id)}
          />
        </div>
      ),
      dataIndex: `m_${motor.id}`,
      key: `m_${motor.id}`,
      align: 'center',
      render: (cell) => cell,
    })),
  ];

  const dataSource = COMPARE_FIELDS.map((field) => {
    const values = motors.map((motor) => motor[field]);
    const numeric = values.filter((value) => typeof value === 'number');
    const rule = BETTER[field];
    let best = null;
    if (numeric.length > 1 && (rule === 'max' || rule === 'min')) {
      best = rule === 'max' ? Math.max(...numeric) : Math.min(...numeric);
    }

    const row = {
      key: field,
      label: t(`detail.field.${field}`),
    };

    motors.forEach((motor, index) => {
      const value = values[index];
      const isBest = best !== null && value === best;
      row[`m_${motor.id}`] = (
        <span className={isBest ? 'rounded bg-green-50 px-2 py-1 font-semibold text-green-700' : 'text-gray-900'}>
          {formatMotorField(motor, field)}
        </span>
      );
    });

    return row;
  });

  const renderBody = () => {
    if (loading) return <Skeleton active paragraph={{ rows: 8 }} />;
    if (motors.length < 2) {
      return (
        <Empty description={t('compare.onlyOne')}>
          <Link to="/catalog">
            <Button type="primary" icon={<SwapOutlined />}>
              {t('compare.goCatalog')}
            </Button>
          </Link>
        </Empty>
      );
    }
    return (
      <Table
        rowKey="key"
        size="middle"
        bordered
        pagination={false}
        scroll={{ x: 'max-content' }}
        columns={columns}
        dataSource={dataSource}
      />
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <PageMeta title={t('compare.title')} description={t('compare.subtitle')} />
      {error && (
        <Alert
          className="mb-4"
          type="error"
          showIcon
          message={t('errors.network')}
          description={error.message}
          action={
            <Button size="small" onClick={() => setError(null)}>
              {t('common.buttons.close')}
            </Button>
          }
        />
      )}

      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">{t('compare.title')}</h1>
          <p className="mt-1 text-sm text-gray-500">{t('compare.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/catalog')}>
            {t('common.nav.catalog')}
          </Button>
          {ids.length > 0 ? (
            <Space>
              <Button icon={<LinkOutlined />} onClick={handleCopyShare}>
                {t('compare.share')}
              </Button>
              <Button danger onClick={clear}>
                {t('common.buttons.clear')}
              </Button>
            </Space>
          ) : null}
        </div>
      </div>

      {ids.length === 0 ? (
        <Card>
          <Empty description={t('compare.empty')}>
            <p className="mb-4 text-sm text-gray-500">{t('compare.emptyHint')}</p>
            <Link to="/catalog">
              <Button type="primary">{t('compare.goCatalog')}</Button>
            </Link>
          </Empty>
        </Card>
      ) : (
        <Card
          title={
            <span className="flex flex-wrap items-center gap-2">
              {items.map((item) => (
                <Tag key={item.id} color="blue" className="!m-0">
                  {item.model}
                </Tag>
              ))}
            </span>
          }
        >
          {renderBody()}
        </Card>
      )}
    </div>
  );
}
