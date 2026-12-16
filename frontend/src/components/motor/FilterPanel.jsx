/**
 * components/motor/FilterPanel.jsx
 * 多维筛选面板：常用 6 项直接展示，其余收进「更多筛选」，避免首屏被 16 个输入框淹没。
 * 筛选防抖由 useMotors 负责。
 */
import { Button, Card, Col, Form, Input, InputNumber, Row, Select, Space } from 'antd';
import { ClearOutlined, DownOutlined, SearchOutlined, UpOutlined } from '@ant-design/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FILTER_DEFINITIONS, PRIMARY_FILTER_KEYS, createInitialFilters } from '../../utils/constants';

function RangeField({ value = {}, onChange, placeholder, step, min, label }) {
  const range = value || {};
  return (
    <div className="flex items-center gap-1">
      <InputNumber
        className="w-full"
        min={min}
        step={step}
        placeholder={placeholder}
        value={range.min}
        onChange={(next) => onChange({ ...range, min: next })}
        aria-label={`${label} min`}
      />
      <span className="shrink-0 text-gray-400">~</span>
      <InputNumber
        className="w-full"
        min={min}
        step={step}
        placeholder={placeholder}
        value={range.max}
        onChange={(next) => onChange({ ...range, max: next })}
        aria-label={`${label} max`}
      />
    </div>
  );
}

export default function FilterPanel({ filters, onFilterChange, onReset, loading = false, activeCount = 0 }) {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const [expanded, setExpanded] = useState(false);

  // 首次渲染用调用方传入的状态（可能来自 URL），之后由表单自己维护；
  // 故意只取一次快照，filters 后续变化不应回灌表单（否则会把用户正在输入的值冲掉）
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialValues = useMemo(() => filters || createInitialFilters(), []);
  const primaryDefs = useMemo(
    () => FILTER_DEFINITIONS.filter((def) => PRIMARY_FILTER_KEYS.includes(def.key)),
    []
  );
  const extraDefs = useMemo(
    () => FILTER_DEFINITIONS.filter((def) => !PRIMARY_FILTER_KEYS.includes(def.key)),
    []
  );

  const handleValuesChange = (changed, allValues) => {
    const [key] = Object.keys(changed);
    if (!key) return;
    onFilterChange(key, allValues[key] ?? null);
  };

  const handleReset = () => {
    // resetFields 会回到 initialValues（可能是 URL 带来的筛选），这里显式清成默认值
    form.setFieldsValue(createInitialFilters());
    onReset();
  };

  const renderControl = (def) => {
    switch (def.type) {
      case 'range':
        return (
          <RangeField
            placeholder={def.placeholder}
            step={def.step}
            min={0}
            label={t(def.labelKey)}
          />
        );
      case 'number':
        return (
          <InputNumber
            className="w-full"
            min={def.min}
            max={def.max}
            step={def.step}
            placeholder={def.placeholder}
            aria-label={t(def.labelKey)}
          />
        );
      case 'select':
        return (
          <Select
            allowClear
            placeholder={t('catalog.filter.placeholder.select')}
            options={def.options.map((option) => ({ value: option, label: String(option) }))}
          />
        );
      case 'text':
      default:
        return <Input allowClear placeholder={t(def.placeholder)} />;
    }
  };

  const renderCols = (defs) =>
    defs.map((def) => (
      <Col key={def.key} xs={24} sm={12} lg={6}>
        <Form.Item name={def.key} label={t(def.labelKey)}>
          {renderControl(def)}
        </Form.Item>
      </Col>
    ));

  return (
    <Card
      title={
        <Space>
          <SearchOutlined className="text-blue-600" />
          <span>{t('catalog.filter.title')}</span>
          {activeCount > 0 && (
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">
              {t('catalog.filter.activeCount', { count: activeCount })}
            </span>
          )}
        </Space>
      }
      extra={
        <Button size="small" icon={<ClearOutlined />} onClick={handleReset} disabled={loading}>
          {t('common.buttons.reset')}
        </Button>
      }
      styles={{ body: { paddingBottom: 8 } }}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={initialValues}
        onValuesChange={handleValuesChange}
        requiredMark={false}
        className="[&_.ant-form-item]:mb-4"
      >
        <Row gutter={12}>{renderCols(primaryDefs)}</Row>
        {expanded && <Row gutter={12}>{renderCols(extraDefs)}</Row>}
        <div className="text-center">
          <Button type="link" size="small" onClick={() => setExpanded((prev) => !prev)}>
            {expanded
              ? t('catalog.filter.collapse')
              : t('catalog.filter.expand', { count: extraDefs.length })}
            {expanded ? <UpOutlined /> : <DownOutlined />}
          </Button>
        </div>
      </Form>
    </Card>
  );
}
