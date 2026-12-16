/**
 * pages/Home.jsx
 * 首页：Hero + 实时统计（来自接口）+ 核心特性
 */
import { useEffect, useState } from 'react';
import { Button, Card, Col, Row, Skeleton, Statistic, Tag } from 'antd';
import {
  AppstoreOutlined,
  ArrowRightOutlined,
  BlockOutlined,
  GlobalOutlined,
  SettingOutlined,
  SwapOutlined,
  ThunderboltFilled,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PageMeta from '../components/common/PageMeta';
import { fetchMotorStats } from '../api/motors';
import { FILTER_DEFINITIONS } from '../utils/constants';
import { formatNumber } from '../utils/format';

const FEATURES = [
  { key: 'filter', icon: <AppstoreOutlined />, color: 'bg-blue-50 text-blue-600' },
  { key: 'compare', icon: <SwapOutlined />, color: 'bg-emerald-50 text-emerald-600' },
  { key: 'view3d', icon: <BlockOutlined />, color: 'bg-violet-50 text-violet-600' },
  { key: 'i18n', icon: <GlobalOutlined />, color: 'bg-amber-50 text-amber-600' },
  { key: 'admin', icon: <SettingOutlined />, color: 'bg-rose-50 text-rose-600' },
];

export default function Home() {
  const { t } = useTranslation();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchMotorStats()
      .then((res) => {
        if (!active) return;
        setStats(res.data || { total: 0, powerMin: null, powerMax: null });
      })
      .catch(() => {
        // 统计失败不影响首页其余内容，展示占位而不是编造数字
        if (active) setStats({ total: null, powerMin: null, powerMax: null });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const powerRange =
    stats && stats.powerMin !== null && stats.powerMax !== null
      ? `${formatNumber(stats.powerMin)}–${formatNumber(stats.powerMax)} kW`
      : '—';

  return (
    <div>
      <PageMeta title={t('common.nav.home')} />

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-blue-500 to-indigo-600">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-white/5" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
          <Tag color="rgba(255,255,255,0.18)" className="!border-white/30 !text-white">
            <ThunderboltFilled className="mr-1" />
            NexMotor
          </Tag>
          <h1 className="mt-4 max-w-3xl text-3xl font-bold leading-tight text-white md:text-5xl">
            {t('home.hero.title')}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-blue-50 md:text-lg">
            {t('home.hero.subtitle')}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/catalog">
              <Button size="large" type="default" className="!font-medium">
                {t('home.hero.cta.catalog')}
                <ArrowRightOutlined />
              </Button>
            </Link>
            <Link to="/compare">
              <Button size="large" ghost className="!border-white/60 !text-white">
                {t('home.hero.cta.compare')}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 实时统计 */}
      <section className="mx-auto -mt-10 max-w-6xl px-4 md:px-8">
        <Card className="shadow-lg shadow-blue-100/60">
          {loading ? (
            <Skeleton active paragraph={{ rows: 1 }} />
          ) : (
            <Row gutter={[24, 16]}>
              <Col xs={12} md={6}>
                <Statistic title={t('home.stats.motors')} value={stats?.total ?? 0} />
              </Col>
              <Col xs={12} md={6}>
                <Statistic title={t('home.stats.filters')} value={FILTER_DEFINITIONS.length} />
              </Col>
              <Col xs={12} md={6}>
                <Statistic title={t('home.stats.power')} value={powerRange} valueStyle={{ fontSize: 22 }} />
              </Col>
              <Col xs={12} md={6}>
                <Statistic title={t('home.stats.languages')} value={t('home.stats.languageValue')} />
              </Col>
            </Row>
          )}
        </Card>
      </section>

      {/* 核心特性 */}
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-8">
        <h2 className="text-2xl font-semibold text-gray-900">{t('home.features.title')}</h2>
        <Row gutter={[16, 16]} className="mt-6">
          {FEATURES.map((feature) => (
            <Col key={feature.key} xs={24} sm={12} lg={8}>
              <Card className="h-full" hoverable>
                <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-lg text-lg ${feature.color}`}>
                  {feature.icon}
                </div>
                <h3 className="text-base font-semibold text-gray-900">{t(`home.features.${feature.key}.title`)}</h3>
                <p className="mt-1 text-sm leading-relaxed text-gray-500">
                  {t(`home.features.${feature.key}.desc`, {
                    count: feature.key === 'filter' ? FILTER_DEFINITIONS.length : undefined,
                  })}
                </p>
              </Card>
            </Col>
          ))}
        </Row>
      </section>
    </div>
  );
}
