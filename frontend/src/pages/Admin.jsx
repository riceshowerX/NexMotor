/**
 * pages/Admin.jsx
 * 管理后台：电机列表（CRUD / 导出）+ 修改密码
 * 路由层面已由 ProtectedRoute 保护。
 */
import { useEffect, useState } from 'react';
import { Alert, App, Button, Card, Form, Input, Tabs } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MotorTable from '../components/motor/MotorTable';
import PageMeta from '../components/common/PageMeta';
import { useAuth } from '../context/AuthContext';
import { changePassword } from '../api/auth';
import { resolveErrorMessage } from '../utils/errors';

function ChangePasswordForm() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { clearSession } = useAuth();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (values) => {
    setSubmitting(true);
    setError(null);
    try {
      await changePassword(values.oldPassword, values.newPassword);
      form.resetFields();
      message.success(t('auth.changePassword.relogin'));
      // 改密后后端已吊销旧令牌，这里主动清理并回到登录页
      clearSession();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(resolveErrorMessage(err, t, 'auth.changePassword.failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md">
      <Form form={form} layout="vertical" onFinish={handleSubmit} requiredMark={false}>
        <Form.Item
          name="oldPassword"
          label={t('auth.changePassword.old')}
          rules={[{ required: true, message: t('auth.required.password') }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label={t('auth.changePassword.new')}
          rules={[
            { required: true, message: t('auth.required.password') },
            { min: 8, message: t('auth.changePassword.minLength') },
            {
              validator: (_, value) => {
                if (!value || (/[A-Za-z]/.test(value) && /\d/.test(value))) return Promise.resolve();
                return Promise.reject(new Error(t('auth.changePassword.minLength')));
              },
            },
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label={t('auth.changePassword.confirm')}
          dependencies={['newPassword']}
          rules={[
            { required: true, message: t('auth.required.password') },
            ({ getFieldValue }) => ({
              validator: (_, value) => {
                if (!value || getFieldValue('newPassword') === value) return Promise.resolve();
                return Promise.reject(new Error(t('auth.changePassword.mismatch')));
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>

        {error ? <Alert className="mb-4" type="error" showIcon message={error} /> : null}

        <Button type="primary" htmlType="submit" icon={<LockOutlined />} loading={submitting}>
          {t('auth.changePassword.submit')}
        </Button>
      </Form>
    </div>
  );
}

export default function Admin() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const [activeKey, setActiveKey] = useState('list');

  useEffect(() => {
    document.title = `${t('admin.title')} · ${t('common.appName')}`;
  }, [t]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <PageMeta title={t('admin.title')} />
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">{t('admin.title')}</h1>
        <p className="mt-1 text-sm text-gray-500">
          {loading ? t('common.loading') : t('admin.welcome', { name: user?.username || 'admin' })}
        </p>
      </div>

      <Card>
        <Tabs
          activeKey={activeKey}
          onChange={setActiveKey}
          destroyInactiveTabPane
          items={[
            { key: 'list', label: t('admin.tabs.list'), children: <MotorTable /> },
            { key: 'password', label: t('admin.tabs.changePassword'), children: <ChangePasswordForm /> },
          ]}
        />
      </Card>
    </div>
  );
}
