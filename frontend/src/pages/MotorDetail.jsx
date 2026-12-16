/**
 * pages/MotorDetail.jsx
 * 详情页：图片 / 关键指标 / 分组参数表 / 3D 入口 / 加入对比
 */
import { useEffect, useState } from 'react';
import { Alert, App, Button, Card, Col, Result, Row, Skeleton, Space, Tag } from 'antd';
import {
  ArrowLeftOutlined,
  BlockOutlined,
  PrinterOutlined,
  ReloadOutlined,
  SwapOutlined,
  ThunderboltFilled,
} from '@ant-design/icons';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SpecTable from '../components/motor/SpecTable';
import MotorCard from '../components/motor/MotorCard';
import PageMeta from '../components/common/PageMeta';
import { fetchMotor, fetchRelatedMotors } from '../api/motors';
import { useCompare } from '../context/CompareContext';
import { formatMotorField } from '../utils/format';
import { resolveErrorMessage } from '../utils/errors';

const HIGHLIGHT_FIELDS = ['power', 'rpm', 'voltage', 'efficiency'];

export default function MotorDetail() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { isSelected, toggle, limit } = useCompare();

  const [motor, setMotor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [related, setRelated] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError(null);
    setImageFailed(false);

    fetchMotor(id, { signal: controller.signal })
      .then((res) => {
        if (active) setMotor(res.data);
        // 相关型号失败不影响主内容，静默降级为空列表
        return fetchRelatedMotors(id, 4)
          .then((relatedRes) => {
            if (active) setRelated(relatedRes.data || []);
          })
          .catch(() => {});
      })
      .catch((err) => {
        if (!active || err.code === 'ERR_CANCELED') return;
        setError(err);
        setMotor(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <Skeleton active avatar paragraph={{ rows: 6 }} />
      </div>
    );
  }

  if (error) {
    const notFound = error.status === 404;
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-8">
        <Result
          status={notFound ? '404' : 'error'}
          title={notFound ? t('detail.notFound') : t('errors.loadFailed')}
          subTitle={notFound ? undefined : resolveErrorMessage(error, t)}
          extra={
            <Space>
              <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/catalog')}>
                {t('detail.back')}
              </Button>
              {notFound ? null : (
                <Button type="primary" icon={<ReloadOutlined />} onClick={() => navigate(0)}>
                  {t('common.buttons.retry')}
                </Button>
              )}
            </Space>
          }
        />
      </div>
    );
  }

  if (!motor) return null;

  const selected = isSelected(motor.id);

  const handleCompare = () => {
    const status = toggle(motor.id, motor.model);
    if (status === 'full') {
      message.warning(t('compare.maxReached', { count: limit }));
      return;
    }
    message.success(t(status === 'added' ? 'compare.added' : 'compare.removed'));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <PageMeta
        title={`${motor.model} ${t('detail.title')}`}
        description={motor.description || `${motor.model} ${t('detail.specTitle')}`}
      />

      <div className="mb-4 flex items-center justify-between print:hidden">
        <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => navigate('/catalog')}>
          {t('detail.back')}
        </Button>
        <Space>
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>
            {t('detail.print')}
          </Button>
          <Button icon={<SwapOutlined />} onClick={handleCompare} type={selected ? 'primary' : 'default'}>
            {t(selected ? 'detail.compare.remove' : 'detail.compare.add')}
          </Button>
          <Button type="primary" icon={<BlockOutlined />} onClick={() => navigate(`/viewer/${motor.id}`)}>
            {t('detail.view3d')}
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={8}>
          <Card className="h-full">
            <div className="flex h-64 items-center justify-center overflow-hidden rounded-lg bg-gray-50">
              {motor.imageUrl && !imageFailed ? (
                <img
                  src={motor.imageUrl}
                  alt={motor.model}
                  className="h-full w-full object-contain"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <img
                  src="/motor-placeholder.svg"
                  alt={t('detail.noImage')}
                  className="h-full w-full object-contain"
                />
              )}
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={16}>
          <Card className="h-full">
            <div className="flex flex-wrap items-center gap-2">
              <ThunderboltFilled className="text-2xl text-blue-600" />
              <h1 className="text-2xl font-semibold text-gray-900">{motor.model}</h1>
              {motor.frameSize ? <Tag color="blue">{motor.frameSize}</Tag> : null}
              {motor.insulation ? <Tag>{t('detail.field.insulation')} {motor.insulation}</Tag> : null}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              {motor.description || '—'}
            </p>

            <Row gutter={[12, 12]} className="mt-4">
              {HIGHLIGHT_FIELDS.map((field) => (
                <Col key={field} xs={12} md={6}>
                  <div className="rounded-lg bg-gray-50 p-3">
                    <div className="text-xs text-gray-500">{t(`detail.field.${field}`)}</div>
                    <div className="mt-1 text-lg font-semibold text-gray-900">
                      {formatMotorField(motor, field)}
                    </div>
                  </div>
                </Col>
              ))}
            </Row>

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-gray-600 md:grid-cols-3">
              <div>
                {t('detail.field.mounting')}：{motor.mounting || '—'}
              </div>
              <div>
                {t('detail.field.ip')}：{motor.ip || '—'}
              </div>
              <div>
                {t('detail.field.weight')}：{formatMotorField(motor, 'weight')}
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      <div className="mt-6">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">{t('detail.specTitle')}</h2>
        <SpecTable motor={motor} />
        <p className="mt-3 hidden text-xs text-gray-500 print:block">
          {t('detail.printFooter', { date: new Date().toLocaleDateString() })}
        </p>
      </div>

      {related.length > 0 && (
        <div className="mt-10 print:hidden">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">{t('detail.relatedTitle')}</h2>
            <Link to="/catalog" className="text-sm text-blue-600 hover:underline">
              {t('detail.relatedMore')}
            </Link>
          </div>
          <Row gutter={[16, 16]}>
            {related.map((item) => (
              <Col key={item.id} xs={24} sm={12} lg={6}>
                <MotorCard motor={item} />
              </Col>
            ))}
          </Row>
        </div>
      )}

      <div className="mt-6 print:hidden">
        <Alert
          type="info"
          showIcon
          message={t('viewer.info')}
          action={
            <Link to={`/viewer/${motor.id}`}>
              <Button size="small" type="primary" ghost>
                {t('detail.view3d')}
              </Button>
            </Link>
          }
        />
      </div>
    </div>
  );
}
