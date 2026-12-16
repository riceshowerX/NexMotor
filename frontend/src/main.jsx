/* eslint-disable react-refresh/only-export-components -- 入口文件只负责挂载，无需 Fast Refresh */
/**
 * main.jsx
 * 入口：ConfigProvider（antd 语言随 i18n） + AntdApp（message 上下文）
 *      + ErrorBoundary + AuthProvider + CompareProvider + Router + App
 */
import { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ConfigProvider, App as AntdApp } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import enUS from 'antd/locale/en_US';
import i18n from './i18n';
import { AuthProvider } from './context/AuthContext';
import { CompareProvider } from './context/CompareContext';
import ErrorBoundary from './components/common/ErrorBoundary';
import App from './App';
import './index.css';

function Root() {
  const [antdLocale, setAntdLocale] = useState(i18n.language === 'en' ? enUS : zhCN);

  useEffect(() => {
    const handler = (lng) => {
      setAntdLocale(lng === 'en' ? enUS : zhCN);
      document.documentElement.lang = lng === 'zh' ? 'zh-CN' : 'en';
    };
    i18n.on('languageChanged', handler);
    return () => {
      i18n.off('languageChanged', handler);
    };
  }, []);

  return (
    <ConfigProvider
      locale={antdLocale}
      theme={{
        token: {
          colorPrimary: '#2563eb',
          borderRadius: 8,
        },
      }}
    >
      <AntdApp>
        <ErrorBoundary>
          <AuthProvider>
            <CompareProvider>
              <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <App />
              </BrowserRouter>
            </CompareProvider>
          </AuthProvider>
        </ErrorBoundary>
      </AntdApp>
    </ConfigProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Root />);
