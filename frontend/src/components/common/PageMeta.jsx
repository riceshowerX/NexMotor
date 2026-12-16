/**
 * components/common/PageMeta.jsx
 * 每个页面设置独立的 <title> 与 meta description（SPA 的 SEO 基础）。
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

const DEFAULT_DESCRIPTION =
  'NexMotor 在线电机选型平台：按功率、电压、转速、效率等参数筛选三相异步电动机，支持参数对比与 3D 查看。';

function upsertMeta(name, content) {
  if (!content) return;
  let tag = document.querySelector(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('name', name);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

export default function PageMeta({ title, description }) {
  const { t, i18n } = useTranslation();

  useEffect(() => {
    const appName = t('common.appName');
    document.title = title ? `${title} · ${appName}` : appName;
    upsertMeta('description', description || DEFAULT_DESCRIPTION);
  }, [title, description, t, i18n.language]);

  return null;
}
