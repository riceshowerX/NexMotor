/**
 * pages/About.jsx
 * 关于页：项目介绍 + 技术栈 + 能力清单
 */
import { Card, Col, List, Row, Tag, Typography } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageMeta from '../components/common/PageMeta';

const { Title, Paragraph } = Typography;

const STACK = [
  { key: 'frontend', items: ['React 18', 'Vite 5', 'Ant Design 5', 'Tailwind CSS', 'react-three-fiber'] },
  { key: 'backend', items: ['Node.js', 'Express 4', 'SQLite 3', 'JWT', 'bcrypt'] },
];

export default function About() {
  const { t } = useTranslation();
  const features = t('about.features', { returnObjects: true });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 md:px-8">
      <PageMeta title={t('about.title')} description={t('about.p1')} />

      <Title level={2}>{t('about.title')}</Title>
      <Paragraph className="!text-gray-600">{t('about.p1')}</Paragraph>
      <Paragraph className="!text-gray-600">{t('about.p2')}</Paragraph>
      <Paragraph className="!text-gray-500">{t('about.p3')}</Paragraph>

      <Row gutter={[16, 16]} className="mt-6">
        {STACK.map((group) => (
          <Col key={group.key} xs={24} md={12}>
            <Card title={t(`about.tech.${group.key}`)} className="h-full">
              <div className="flex flex-wrap gap-2">
                {group.items.map((item) => (
                  <Tag key={item}>{item}</Tag>
                ))}
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      <Card title={t('about.tech.features')} className="mt-4">
        <List
          dataSource={Array.isArray(features) ? features : []}
          renderItem={(item) => (
            <List.Item className="!border-none !py-1">
              <span className="flex items-center gap-2 text-gray-700">
                <CheckCircleFilled className="text-green-500" />
                {item}
              </span>
            </List.Item>
          )}
        />
      </Card>
    </div>
  );
}
