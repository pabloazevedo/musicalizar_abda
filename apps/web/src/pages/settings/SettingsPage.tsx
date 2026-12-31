import { WhatsAppOutlined } from '@ant-design/icons';
import { ConfigProvider, Tabs } from 'antd';
import { PageHeader } from '../../components/PageHeader';
import { readableStatusTheme } from '../../theme/abdaTheme';
import { WhatsAppSettingsPanel } from './WhatsAppSettingsPanel';

export function SettingsPage() {
  return (
    <ConfigProvider theme={readableStatusTheme}>
      <div className="abda-page abda-settings">
        <PageHeader title="Configurações" subtitle="Ajuste as integrações usadas pelo instituto." />
        <Tabs
          items={[
            {
              key: 'whatsapp',
              label: 'WhatsApp',
              icon: <WhatsAppOutlined />,
              children: <WhatsAppSettingsPanel />,
            },
          ]}
        />
      </div>
    </ConfigProvider>
  );
}
