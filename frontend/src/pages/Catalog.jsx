/**
 * pages/Catalog.jsx
 * 选型列表页：筛选面板 + 排序 + 结果网格 + 服务端分页
 *
 * 状态与 URL 双向同步：筛选/排序/页码都会写回 query string，
 * 复制地址即可把「同一份筛选结果」发给同事或收藏。
 */
import { Alert, App, Button, Card, Col, Empty, Pagination, Row, Select, Skeleton, Space, Tooltip } from 'antd';
import { CopyOutlined, DownloadOutlined, ReloadOutlined, SwapOutlined } from '@ant-design/icons';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import FilterPanel from '../components/motor/FilterPanel';
import MotorCard from '../components/motor/MotorCard';
import PageMeta from '../components/common/PageMeta';
import useMotors from '../hooks/useMotors';
import { countActiveFilters, SORT_OPTIONS } from '../utils/constants';
import { buildListSearch, filtersToQuery, parseListState } from '../utils/queryState';
import { downloadMotorsCsv } from '../api/motors';
import { saveBlob } from '../utils/download';
import { resolveErrorMessage } from '../utils/errors';

export default function Catalog() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  // 只在首次挂载时读取 URL，之后以组件状态为准，避免输入过程被 URL 回写打断
  const initialState = useMemo(() => parseListState(searchParams), []); // eslint-disable-line react-hooks/exhaustive-deps

  const {
    filters,
    sortBy,
    setSortBy,
    updateFilter,
    resetFilters,
    data,
    total,
    page,
    pageSize,
    setPage,
    loading,
    error,
    reload,
    query,
  } = useMotors({ pageSize: 12, initialState });

  // 状态 → URL（replace，不污染浏览器历史）
  const queryKey = JSON.stringify(query);
  useEffect(() => {
    setSearchParams(buildListSearch(filters, sortBy, page), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, page]);

  const [exporting, setExporting] = useState(false);

  // 导出「当前筛选 + 当前排序」的结果，方便直接发给客户或做线下比价
  const handleExport = async () => {
    if (total === 0) {
      message.info(t('catalog.exportEmpty'));
      return;
    }
    setExporting(true);
    try {
      const { blob, filename } = await downloadMotorsCsv({ ...filtersToQuery(filters), sortBy });
      saveBlob(blob, filename);
      message.success(t('catalog.exportDone', { count: total }));
    } catch (error) {
      message.error(resolveErrorMessage(error, t, 'catalog.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      message.success(t('catalog.shareCopied'));
    } catch (copyError) {
      message.warning(t('catalog.shareFailed'));
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <PageMeta title={t('catalog.title')} description={t('catalog.subtitle')} />

      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">{t('catalog.title')}</h1>
        <p className="mt-1 text-sm text-gray-500">{t('catalog.subtitle')}</p>
      </div>

      <FilterPanel
        filters={filters}
        activeCount={countActiveFilters(filters)}
        onFilterChange={updateFilter}
        onReset={resetFilters}
        loading={loading}
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Space size={12} wrap>
          <span className="text-sm font-medium text-gray-700">
            {t('catalog.resultCount', { count: total })}
          </span>
          <Link to="/compare" className="text-sm text-blue-600 hover:underline">
            <SwapOutlined /> {t('common.nav.compare')}
          </Link>
          <Button
            type="link"
            size="small"
            icon={<DownloadOutlined />}
            loading={exporting}
            onClick={handleExport}
          >
            {t('catalog.export')}
          </Button>
          <Tooltip title={t('catalog.shareHint')}>
            <Button type="link" size="small" icon={<CopyOutlined />} onClick={handleCopyLink}>
              {t('catalog.share')}
            </Button>
          </Tooltip>
        </Space>
        <Space>
          <span className="text-sm text-gray-500">{t('catalog.sort.label')}</span>
          <Select
            value={sortBy}
            onChange={(value) => {
              setSortBy(value);
              setPage(1);
            }}
            style={{ width: 180 }}
            options={SORT_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) }))}
          />
        </Space>
      </div>

      {error ? (
        <Alert
          className="mt-4"
          type="error"
          showIcon
          message={t('errors.loadFailed')}
          description={resolveErrorMessage(error, t)}
          action={
            <Button size="small" icon={<ReloadOutlined />} onClick={reload}>
              {t('common.buttons.retry')}
            </Button>
          }
        />
      ) : null}

      {loading && data.length === 0 ? (
        <Row gutter={[16, 16]} className="mt-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Col key={index} xs={24} sm={12} lg={6}>
              <Card>
                <Skeleton active paragraph={{ rows: 4 }} />
              </Card>
            </Col>
          ))}
        </Row>
      ) : null}

      {!loading && !error && data.length === 0 ? (
        <div className="mt-12">
          <Empty description={t('catalog.empty')}>
            <Button onClick={resetFilters}>{t('common.buttons.reset')}</Button>
          </Empty>
        </div>
      ) : null}

      <Row gutter={[16, 16]} className="mt-4" align="stretch">
        {data.map((motor) => (
          <Col key={motor.id} xs={24} sm={12} lg={6}>
            <MotorCard motor={motor} />
          </Col>
        ))}
      </Row>

      {total > pageSize ? (
        <div className="mt-8 flex justify-center">
          <Pagination
            current={page}
            pageSize={pageSize}
            total={total}
            showSizeChanger={false}
            onChange={setPage}
            hideOnSinglePage
          />
        </div>
      ) : null}
    </div>
  );
}
