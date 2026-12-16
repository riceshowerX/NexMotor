/**
 * components/motor/MotorTable.jsx
 * 后台 CRUD 表格：服务端分页 + 型号搜索 + 新增/编辑/删除 + CSV 导出
 *
 * 与旧实现的区别：
 * - 分页、搜索都交给后端，不再一次性拉全量再前端切页；
 * - 编辑弹窗在 Modal 打开后再 setFieldsValue，避免 antd「Form 未连接」告警；
 * - 清空可选字段会显式发送 null（旧实现会把这部分过滤掉，导致无法清空）。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tooltip,
} from 'antd';
import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  createMotor,
  deleteMotor,
  downloadMotorsCsv,
  fetchMotors,
  updateMotor,
} from '../../api/motors';
import ImportModal from './ImportModal';
import { saveBlob } from '../../utils/download';
import { MOTOR_FIELDS, SELECT_FIELD_OPTIONS } from '../../utils/constants';
import { formatDateTime, formatWithUnit } from '../../utils/format';
import { resolveErrorMessage } from '../../utils/errors';

const PAGE_SIZE = 10;

export default function MotorTable() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const [form] = Form.useForm();

  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMotors({
        page,
        pageSize: PAGE_SIZE,
        sortBy: 'model_asc',
        ...(keyword ? { model: keyword } : {}),
      });
      setData(res.data || []);
      setTotal(res.total || 0);
    } catch (error) {
      message.error(resolveErrorMessage(error, t, 'errors.loadFailed'));
      setData([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, keyword, t, message]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  // 搜索防抖
  useEffect(() => {
    const timer = setTimeout(() => {
      setKeyword(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (record) => {
    setEditing(record);
    setModalOpen(true);
  };

  // Modal 打开后再回填，避免实例未连接导致的告警/丢值
  const handleAfterOpenChange = (open) => {
    if (!open) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue(editing);
    }
  };

  const rulesOf = (field) => {
    const rules = [];
    if (field.required) rules.push({ required: true, message: t('admin.form.required') });
    if (field.type === 'string' && field.max) {
      rules.push({ max: field.max, message: t('admin.form.maxLength', { count: field.max }) });
    }
    if (field.type === 'number') {
      rules.push({
        validator: (_, value) => {
          if (value === undefined || value === null || value === '') return Promise.resolve();
          if (typeof value !== 'number' || Number.isNaN(value)) {
            return Promise.reject(new Error(t('admin.form.number')));
          }
          if (field.integer && !Number.isInteger(value)) {
            return Promise.reject(new Error(t('admin.form.integer')));
          }
          if (field.exclusiveMin && value <= 0) {
            return Promise.reject(new Error(t('admin.form.positive')));
          }
          if (field.min !== undefined && value < field.min) {
            return Promise.reject(new Error(t('admin.form.nonNegative')));
          }
          if (field.max !== undefined && value > field.max) {
            return Promise.reject(
              new Error(field.max === 1 ? t('admin.form.range0_1') : t('admin.form.range0_100'))
            );
          }
          return Promise.resolve();
        },
      });
    }
    return rules;
  };

  const buildPayload = (values) => {
    const payload = {};
    MOTOR_FIELDS.forEach((field) => {
      const value = values[field.key];
      if (value === undefined) return;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        payload[field.key] = trimmed === '' ? null : trimmed;
        return;
      }
      payload[field.key] = value;
    });
    return payload;
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const payload = buildPayload(values);

      setSubmitting(true);
      if (editing) {
        await updateMotor(editing.id, payload);
      } else {
        await createMotor(payload);
      }
      message.success(t('admin.form.submitSuccess'));
      setModalOpen(false);
      setEditing(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      if (error?.errorFields) return; // 表单校验失败，交给 antd 展示
      message.error(resolveErrorMessage(error, t, 'admin.form.submitFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (record) => {
    try {
      await deleteMotor(record.id);
      message.success(t('admin.table.deleted'));
      // 删掉当前页最后一条时回退一页
      if (data.length === 1 && page > 1) setPage((current) => current - 1);
      else setReloadKey((key) => key + 1);
    } catch (error) {
      message.error(resolveErrorMessage(error, t, 'admin.table.deleteFailed'));
    }
  };

  const handleExport = async () => {
    if (total === 0) {
      message.info(t('admin.table.exportEmpty'));
      return;
    }
    setExporting(true);
    try {
      // 与界面一致：带当前搜索词与排序；用 blob 下载，失败时弹出提示而不是跳到 JSON 页面
      const { blob, filename } = await downloadMotorsCsv({
        sortBy: 'model_asc',
        ...(keyword ? { model: keyword } : {}),
      });
      saveBlob(blob, filename);
      message.success(t('admin.table.exportDone', { count: total }));
    } catch (error) {
      message.error(resolveErrorMessage(error, t, 'admin.table.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        title: t('admin.table.model'),
        dataIndex: 'model',
        key: 'model',
        fixed: 'left',
        width: 160,
        render: (value, record) => (
          <Link to={`/motors/${record.id}`} className="font-medium text-blue-600">
            {value}
          </Link>
        ),
      },
      {
        title: t('admin.table.power'),
        dataIndex: 'power',
        key: 'power',
        width: 110,
        render: (value) => formatWithUnit(value, 'kW'),
      },
      {
        title: t('admin.table.voltage'),
        dataIndex: 'voltage',
        key: 'voltage',
        width: 100,
        render: (value) => formatWithUnit(value, 'V', 0),
      },
      {
        title: t('admin.table.rpm'),
        dataIndex: 'rpm',
        key: 'rpm',
        width: 120,
        render: (value) => formatWithUnit(value, 'rpm', 0),
      },
      {
        title: t('admin.table.efficiency'),
        dataIndex: 'efficiency',
        key: 'efficiency',
        width: 110,
        render: (value) => formatWithUnit(value, '%'),
      },
      { title: t('detail.field.frameSize'), dataIndex: 'frameSize', key: 'frameSize', width: 100 },
      { title: t('detail.field.ip'), dataIndex: 'ip', key: 'ip', width: 90 },
      {
        title: t('admin.table.updatedAt'),
        dataIndex: 'updatedAt',
        key: 'updatedAt',
        width: 170,
        render: (value) => <span className="text-xs text-gray-500">{formatDateTime(value)}</span>,
      },
      {
        title: t('admin.table.actions'),
        key: 'actions',
        fixed: 'right',
        width: 130,
        render: (_, record) => (
          <Space size={4}>
            <Tooltip title={t('common.buttons.edit')}>
              <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEdit(record)} />
            </Tooltip>
            <Popconfirm
              title={t('admin.table.confirmDelete', { model: record.model })}
              onConfirm={() => handleDelete(record)}
              okText={t('common.buttons.confirm')}
              cancelText={t('common.buttons.cancel')}
            >
              <Button size="small" type="text" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </Space>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, data, page]
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Space wrap>
          <Input
            allowClear
            prefix={<SearchOutlined className="text-gray-400" />}
            placeholder={t('admin.table.searchPlaceholder')}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="w-56"
          />
          <Tooltip title={t('common.buttons.refresh')}>
            <Button icon={<ReloadOutlined />} onClick={() => setReloadKey((key) => key + 1)} />
          </Tooltip>
        </Space>
        <Space>
          <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
            {t('admin.table.importButton')}
          </Button>
          <Button icon={<DownloadOutlined />} loading={exporting} onClick={handleExport}>
            {t('admin.table.exportButton')}
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t('admin.table.addButton')}
          </Button>
        </Space>
      </div>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => setReloadKey((key) => key + 1)}
      />

      <Table
        rowKey="id"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={data}
        scroll={{ x: 1100 }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total,
          showSizeChanger: false,
          onChange: setPage,
          showTotal: (count) => t('admin.table.total', { count }),
        }}
      />

      <Modal
        open={modalOpen}
        title={editing ? t('admin.form.edit') : t('admin.form.add')}
        onCancel={() => setModalOpen(false)}
        onOk={handleSubmit}
        confirmLoading={submitting}
        okText={t('common.buttons.save')}
        cancelText={t('common.buttons.cancel')}
        width={820}
        afterOpenChange={handleAfterOpenChange}
        maskClosable={false}
      >
        <Form form={form} layout="vertical" requiredMark="optional" preserve={false}>
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
            {MOTOR_FIELDS.map((field) => (
              <Form.Item
                key={field.key}
                name={field.key}
                label={t(field.labelKey)}
                rules={rulesOf(field)}
                className={field.textarea ? 'sm:col-span-2 lg:col-span-3' : ''}
              >
                {field.textarea ? (
                  <Input.TextArea rows={3} maxLength={field.max} showCount />
                ) : SELECT_FIELD_OPTIONS[field.key] ? (
                  <Select
                    allowClear
                    options={SELECT_FIELD_OPTIONS[field.key].map((option) => ({
                      value: option,
                      label: String(option),
                    }))}
                  />
                ) : field.type === 'number' ? (
                  <InputNumber
                    className="w-full"
                    step={field.step || 1}
                    min={field.min}
                    max={field.max}
                  />
                ) : (
                  <Input maxLength={field.max} placeholder={t('admin.form.clearHint')} />
                )}
              </Form.Item>
            ))}
          </div>
        </Form>
      </Modal>
    </div>
  );
}
