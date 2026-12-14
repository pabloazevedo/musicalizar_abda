import type { ReactNode } from 'react';
import { Space, Typography } from 'antd';
import { ABDA } from '../theme/abdaTheme';

type Props = {
  title: string;
  subtitle?: string;
  extra?: ReactNode;
};

export function PageHeader({ title, subtitle, extra }: Props) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        gap: 16,
        marginBottom: 20,
        flexWrap: 'wrap',
      }}
    >
      <div>
        <Typography.Title
          level={2}
          className="abda-display"
          style={{ margin: 0, color: ABDA.primary, fontSize: 28 }}
        >
          {title}
        </Typography.Title>
        {subtitle && (
          <Typography.Paragraph
            type="secondary"
            style={{ margin: '6px 0 0', maxWidth: 520 }}
          >
            {subtitle}
          </Typography.Paragraph>
        )}
      </div>
      {extra && <Space wrap>{extra}</Space>}
    </div>
  );
}
