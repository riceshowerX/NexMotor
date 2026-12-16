/**
 * components/common/ErrorBoundary.jsx
 * 全局 / 局部错误边界：任何渲染异常都不再导致整页白屏。
 */
/* eslint-disable react-refresh/only-export-components -- 文件内同时导出错误边界与其降级视图，拆开会让错误处理更难维护 */
import { Component } from 'react';
import { Button, Result, Space, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

const { Paragraph, Text } = Typography;

function FallbackView({ error, onReset, title, description, className = '' }) {
  const { t } = useTranslation();
  return (
    <div className={`flex min-h-[50vh] items-center justify-center px-4 ${className}`}>
      <Result
        status="warning"
        title={title || t('errors.generic')}
        subTitle={description}
        extra={
          <Space>
            <Button type="primary" onClick={onReset}>
              {t('common.buttons.retry')}
            </Button>
            <Button onClick={() => window.location.assign('/')}>{t('common.backHome')}</Button>
          </Space>
        }
      >
        {error ? (
          <Paragraph>
            <Text type="secondary" className="break-all text-xs">
              {error.message}
            </Text>
          </Paragraph>
        ) : null}
      </Result>
    </div>
  );
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.handleReset = this.handleReset.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // 生产环境可在此接入监控上报
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  handleReset() {
    this.setState({ error: null });
    if (typeof this.props.onReset === 'function') this.props.onReset();
  }

  render() {
    const { error } = this.state;
    if (error) {
      return (
        <FallbackView
          error={error}
          onReset={this.handleReset}
          title={this.props.title}
          description={this.props.description}
          className={this.props.className}
        />
      );
    }
    return this.props.children;
  }
}
