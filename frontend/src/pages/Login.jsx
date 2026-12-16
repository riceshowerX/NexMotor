/**
 * pages/Login.jsx
 * 登录页：登录成功后回到来源页（默认 /admin），失败展示本地化错误。
 */
import { useState } from 'react';
import { App, Button, Card, Form, Input, Typography } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PageMeta from '../components/common/PageMeta';
import { useAuth } from '../context/AuthContext';
import { resolveErrorMessage } from '../utils/errors';

const { Title, Text } = Typography;

export default function Login() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { login, token } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitting, setSubmitting] = useState(false);

  const from = location.state?.from || '/admin';

  if (token) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (values) => {
    setSubmitting(true);
    try {
      await login(values.username.trim(), values.password);
      message.success(t('auth.loginSuccess'));
      navigate(from, { replace: true });
    } catch (error) {
      message.error(resolveErrorMessage(error, t, 'auth.loginFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gray-50 px-4 py-12">
      <PageMeta title={t('auth.login.title')} />
      <Card className="w-full max-w-sm shadow-sm">
        <div className="mb-6 text-center">
          <Title level={3} className="!mb-1">
            {t('auth.login.title')}
          </Title>
          <Text type="secondary">{t('auth.login.subtitle')}</Text>
        </div>

        <Form layout="vertical" onFinish={handleSubmit} requiredMark={false} autoComplete="on">
          <Form.Item
            name="username"
            label={t('auth.username')}
            rules={[{ required: true, message: t('auth.required.username') }]}
          >
            <Input prefix={<UserOutlined className="text-gray-400" />} autoComplete="username" maxLength={64} />
          </Form.Item>
          <Form.Item
            name="password"
            label={t('auth.password')}
            rules={[{ required: true, message: t('auth.required.password') }]}
          >
            <Input.Password
              prefix={<LockOutlined className="text-gray-400" />}
              autoComplete="current-password"
              maxLength={128}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={submitting}>
            {t('auth.loginButton')}
          </Button>
        </Form>
      </Card>
    </div>
  );
}
