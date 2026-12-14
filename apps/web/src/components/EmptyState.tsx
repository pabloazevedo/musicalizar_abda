import { Button } from 'antd';
import type { ReactNode } from 'react';

type Props = {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
};

export function EmptyState({ title, description, actionLabel, onAction, icon }: Props) {
  return (
    <div className="abda-empty abda-surface-panel">
      {icon && <div style={{ fontSize: 28, marginBottom: 12, opacity: 0.7 }}>{icon}</div>}
      <p className="abda-empty__title">{title}</p>
      <p style={{ margin: '0 auto 16px', maxWidth: 360 }}>{description}</p>
      {actionLabel && onAction && (
        <Button type="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
