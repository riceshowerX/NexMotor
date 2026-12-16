/**
 * components/motor/SpecTable.jsx
 * 详情参数表：按「基本 / 性能 / 结构」三组分区展示，不再把 20 个参数挤成一张超宽表。
 * 说明：imageUrl 属于展示资源，不再作为技术参数出现在表内。
 */
import { Card, Descriptions } from 'antd';
import { useTranslation } from 'react-i18next';
import { MOTOR_GROUPS } from '../../utils/constants';
import { formatMotorField } from '../../utils/format';

export default function SpecTable({ motor }) {
  const { t } = useTranslation();

  if (!motor) return null;

  return (
    <div className="space-y-4">
      {MOTOR_GROUPS.map((group) => {
        const items = group.fields
          .filter((field) => field !== 'imageUrl')
          .map((field) => ({
            key: field,
            label: <span className="whitespace-nowrap text-gray-500">{t(`detail.field.${field}`)}</span>,
            children: <span className="font-medium text-gray-900">{formatMotorField(motor, field)}</span>,
          }));

        return (
          <Card key={group.key} title={t(group.titleKey)} size="small" styles={{ body: { padding: 0 } }}>
            <Descriptions
              bordered
              size="small"
              column={{ xs: 1, sm: 2, lg: 2 }}
              items={items}
              className="[&_.ant-descriptions-item-label]:bg-gray-50"
            />
          </Card>
        );
      })}
    </div>
  );
}
