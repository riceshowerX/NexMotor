/**
 * components/motor/ImportModal.jsx
 * CSV 批量导入：选择文件 → 先 dryRun 校验（不写库）→ 展示明细 → 确认写库
 *
 * 为什么先校验：供应商的表格常有空行、重复型号、数字带单位，
 * 直接写库会出现「导入一半失败一半」，用户不知道到底进了多少。
 */
import { useMemo, useState } from 'react';
import { Alert, App, Button, Modal, Space, Table, Tag, Typography, Upload } from 'antd';
import { DownloadOutlined, InboxOutlined, ReloadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { importMotorsCsv } from '../../api/motors';
import { buildCsvTemplate, saveBlob } from '../../utils/download';
import { resolveErrorMessage } from '../../utils/errors';

/** 与后端导出/导入保持一致的表头（同时也是模板表头） */
const TEMPLATE_COLUMNS = [
  { title: '型号' }, { title: '机座号' }, { title: '额定功率(kW)' }, { title: '额定电压(V)' },
  { title: '额定转速(rpm)' }, { title: '效率(%)' }, { title: '功率因数' }, { title: '频率(Hz)' },
  { title: '极数' }, { title: '防护等级' }, { title: '绝缘等级' }, { title: '安装方式' },
  { title: '接法' }, { title: '重量(kg)' }, { title: '堵转转矩倍数' }, { title: '最大转矩倍数' },
  { title: '起动电流倍数' }, { title: '噪声(dB)' }, { title: '描述' },
];

const TEMPLATE_SAMPLE = [
  'Y160M-4', '160M', '11', '380', '1460', '91.5', '0.84', '50', '4', 'IP55', 'F', 'IM B3',
  'Y', '95', '2.2', '2.4', '6.5', '72', '三相异步电动机，适用于一般机械设备',
];

export default function ImportModal({ open, onClose, onImported }) {
  const { t } = useTranslation();
  const { message } = App.useApp();

  const [fileName, setFileName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState(null);
  const [done, setDone] = useState(false);

  const reset = () => {
    setFileName('');
    setCsvText('');
    setReport(null);
    setChecking(false);
    setImporting(false);
    setDone(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleDownloadTemplate = () => {
    const csv = buildCsvTemplate(TEMPLATE_COLUMNS, TEMPLATE_SAMPLE);
    saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'nexmotor-import-template.csv');
  };

  const runDryRun = async (text) => {
    setChecking(true);
    setReport(null);
    try {
      const res = await importMotorsCsv(text, { dryRun: true });
      setReport(res.data);
    } catch (error) {
      message.error(resolveErrorMessage(error, t, 'admin.import.failed'));
      setCsvText('');
      setFileName('');
    } finally {
      setChecking(false);
    }
  };

  const handleFile = async (file) => {
    if (!/\.csv$/i.test(file.name)) {
      message.warning(t('admin.import.onlyCsv'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > 2 * 1024 * 1024) {
      message.warning(t('admin.import.tooLarge'));
      return Upload.LIST_IGNORE;
    }

    const text = await file.text();
    setFileName(file.name);
    setCsvText(text);
    setDone(false);
    await runDryRun(text);
    return Upload.LIST_IGNORE;
  };

  const handleImport = async () => {
    if (!csvText) return;
    setImporting(true);
    try {
      const res = await importMotorsCsv(csvText);
      setReport(res.data);
      setDone(true);
      message.success(t('admin.import.done', { count: res.data.imported }));
      onImported?.();
    } catch (error) {
      message.error(resolveErrorMessage(error, t, 'admin.import.failed'));
    } finally {
      setImporting(false);
    }
  };

  const errorColumns = useMemo(
    () => [
      { title: t('admin.import.line'), dataIndex: 'line', width: 80 },
      { title: t('admin.table.model'), dataIndex: 'model', width: 160, render: (value) => value || '—' },
      { title: t('admin.import.reason'), dataIndex: 'message' },
    ],
    [t]
  );

  const summary = report && (
    <div className="mt-4 space-y-3">
      <Space wrap>
        <Tag>{t('admin.import.totalRows', { count: report.total })}</Tag>
        <Tag color={report.valid > 0 ? 'green' : 'default'}>
          {t('admin.import.validRows', { count: report.valid })}
        </Tag>
        <Tag color={report.skipped > 0 ? 'orange' : 'default'}>
          {t('admin.import.skippedRows', { count: report.skipped })}
        </Tag>
      </Space>

      {done ? (
        <Alert type="success" showIcon message={t('admin.import.imported', { count: report.imported })} />
      ) : report.valid > 0 ? (
        <Alert
          type="info"
          showIcon
          message={t('admin.import.previewHint')}
          description={report.preview.map((item) => item.model).join('、')}
        />
      ) : (
        <Alert type="warning" showIcon message={t('admin.import.nothingValid')} />
      )}

      {report.errors.length > 0 && (
        <div>
          <Typography.Text type="secondary" className="text-xs">
            {t('admin.import.errorHint')}
          </Typography.Text>
          <Table
            className="mt-2"
            size="small"
            rowKey={(row, index) => `${row.line}-${index}`}
            dataSource={report.errors}
            columns={errorColumns}
            pagination={{ pageSize: 5, hideOnSinglePage: true }}
            scroll={{ y: 220 }}
          />
        </div>
      )}
    </div>
  );

  return (
    <Modal
      open={open}
      title={t('admin.import.title')}
      onCancel={handleClose}
      width={720}
      footer={[
        <Button key="template" icon={<DownloadOutlined />} onClick={handleDownloadTemplate}>
          {t('admin.import.template')}
        </Button>,
        csvText ? (
          <Button key="reset" icon={<ReloadOutlined />} onClick={reset} disabled={importing}>
            {t('admin.import.reselect')}
          </Button>
        ) : null,
        <Button key="cancel" onClick={handleClose}>
          {t('common.buttons.cancel')}
        </Button>,
        <Button
          key="ok"
          type="primary"
          loading={importing}
          disabled={!report || report.valid === 0 || done || checking}
          onClick={handleImport}
        >
          {t('admin.import.confirm', { count: report?.valid || 0 })}
        </Button>,
      ]}
    >
      <Alert type="info" showIcon message={t('admin.import.tip')} className="mb-4" />

      <Upload.Dragger
        accept=".csv"
        multiple={false}
        showUploadList={false}
        beforeUpload={handleFile}
        disabled={checking || importing}
      >
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p className="ant-upload-text">{fileName || t('admin.import.dropHint')}</p>
        <p className="ant-upload-hint">{t('admin.import.dropSubHint')}</p>
      </Upload.Dragger>

      {checking && <Alert className="mt-4" type="info" showIcon message={t('admin.import.checking')} />}
      {summary}
    </Modal>
  );
}
