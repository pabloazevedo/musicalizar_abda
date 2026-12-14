import {
  BellOutlined,
  LogoutOutlined,
  ReadOutlined,
  TeamOutlined,
  UserOutlined,
  UsergroupAddOutlined,
} from '@ant-design/icons';
import { Avatar, Layout, Menu, Space, Typography, theme } from 'antd';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api/client';
import { ABDA } from '../theme/abdaTheme';
import { APP_VERSION } from '../version';

const { Header, Sider, Content, Footer } = Layout;

export function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = theme.useToken();

  const items = [
    { key: '/turmas', icon: <ReadOutlined />, label: <Link to="/turmas">Turmas</Link> },
    { key: '/alunos', icon: <TeamOutlined />, label: <Link to="/alunos">Alunos</Link> },
    ...(api.isStaff
      ? [
          {
            key: '/professores',
            icon: <UserOutlined />,
            label: <Link to="/professores">Professores</Link>,
          },
        ]
      : []),
    ...(api.isSystemAnalyst
      ? [
          {
            key: '/usuarios',
            icon: <UsergroupAddOutlined />,
            label: <Link to="/usuarios">Usuários</Link>,
          },
        ]
      : []),
    { key: '/avisos', icon: <BellOutlined />, label: <Link to="/avisos">Avisos</Link> },
  ];

  const selected =
    items.find((i) => location.pathname.startsWith(i.key))?.key ?? '/turmas';

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        breakpoint="lg"
        collapsedWidth={64}
        width={240}
        style={{ position: 'relative' }}
      >
        <div
          style={{
            padding: '16px 20px',
            color: ABDA.secondary,
            fontWeight: 700,
            fontSize: 16,
          }}
        >
          Musicalizar - Abda
        </div>
        <Menu theme="dark" mode="inline" selectedKeys={[selected]} items={items} />
        <div
          style={{
            position: 'absolute',
            bottom: 16,
            left: 0,
            right: 0,
            textAlign: 'center',
            color: 'rgba(255,255,255,0.55)',
            fontSize: 12,
          }}
        >
          v{APP_VERSION}
        </div>
      </Sider>
      <Layout>
        <Header
          style={{
            background: token.colorBgContainer,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingInline: 24,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Typography.Text type="secondary">Gestão acadêmica</Typography.Text>
          <Space>
            <Avatar style={{ background: ABDA.primary }}>
              {(user?.displayName ?? '?').slice(0, 1).toUpperCase()}
            </Avatar>
            <div>
              <div style={{ fontWeight: 600, lineHeight: 1.2 }}>{user?.displayName}</div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {user?.roleLabel}
                {user?.isTeacher ? ' · perfil docente' : ''}
              </Typography.Text>
            </div>
            <LogoutOutlined
              title="Sair"
              style={{ cursor: 'pointer', fontSize: 18 }}
              onClick={() => {
                logout();
                navigate('/login');
              }}
            />
          </Space>
        </Header>
        <Content style={{ margin: 24 }}>
          <Outlet />
        </Content>
        <Footer style={{ textAlign: 'center', color: token.colorTextSecondary }}>
          Musicalizar - Abda · v{APP_VERSION}
        </Footer>
      </Layout>
    </Layout>
  );
}
