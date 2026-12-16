import {
  BellOutlined,
  FileProtectOutlined,
  LogoutOutlined,
  ReadOutlined,
  TeamOutlined,
  UserOutlined,
  UsergroupAddOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Layout, Menu, Space, Tag, Typography, theme } from 'antd';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api/client';
import { BrandMark } from '../components/BrandMark';
import { ABDA } from '../theme/abdaTheme';
import { APP_VERSION } from '../version';

const { Header, Sider, Content } = Layout;

const TITLES: Record<string, { title: string; subtitle: string }> = {
  '/turmas': {
    title: 'Turmas',
    subtitle: 'Organize aulas, matrículas e chamada do dia.',
  },
  '/alunos': {
    title: 'Alunos',
    subtitle: 'Cadastro e acompanhamento no seu escopo.',
  },
  '/alunos/novo': {
    title: 'Ficha de inscrição',
    subtitle: 'Cadastro completo com LGPD e autorização de estudo.',
  },
  '/alunos/editar': {
    title: 'Editar aluno',
    subtitle: 'Atualize cadastro, documentos e consentimentos.',
  },
  '/professores': {
    title: 'Professores',
    subtitle: 'Perfis docentes e papéis no sistema.',
  },
  '/usuarios': {
    title: 'Usuários',
    subtitle: 'Coordenação, analistas e vínculo docente.',
  },
  '/avisos': {
    title: 'Avisos',
    subtitle: 'Comunicados WhatsApp para turmas e alunos do seu escopo.',
  },
  '/prestacao-contas': {
    title: 'Prestação de contas',
    subtitle: 'Listas de presença, frequência, público atendido e diário.',
  },
};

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
    {
      key: '/prestacao-contas',
      icon: <FileProtectOutlined />,
      label: <Link to="/prestacao-contas">Prestação de contas</Link>,
    },
  ];

  const selected =
    [...items]
      .sort((a, b) => b.key.length - a.key.length)
      .find((i) => location.pathname.startsWith(i.key))?.key ?? '/turmas';
  const editStudent = /^\/alunos\/[^/]+\/editar$/.test(location.pathname);
  const meta =
    (editStudent ? TITLES['/alunos/editar'] : undefined) ??
    TITLES[location.pathname] ??
    TITLES[selected] ??
    TITLES['/turmas'];

  return (
    <Layout style={{ minHeight: '100vh', background: 'transparent' }}>
      <Sider
        className="abda-shell-sider"
        breakpoint="lg"
        collapsedWidth={72}
        width={248}
        style={{ position: 'relative' }}
      >
        <div style={{ padding: '20px 18px 12px' }}>
          <BrandMark variant="white" height={38} />
          <div
            className="abda-display"
            style={{
              color: '#fff',
              fontWeight: 700,
              fontSize: 15,
              marginTop: 14,
              lineHeight: 1.2,
            }}
          >
            Musicalizar - Instituto Abda
          </div>
          <Typography.Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 12 }}>
            Escola de música
          </Typography.Text>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selected]}
          items={items}
          style={{ borderInlineEnd: 0, paddingInline: 8 }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            left: 0,
            right: 0,
            textAlign: 'center',
            color: 'rgba(255,255,255,0.4)',
            fontSize: 11,
            letterSpacing: '0.06em',
          }}
        >
          v{APP_VERSION}
        </div>
      </Sider>
      <Layout style={{ background: 'transparent' }}>
        <Header
          className="abda-shell-header"
          style={{
            background: token.colorBgContainer,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingInline: 28,
            height: 68,
            lineHeight: '68px',
          }}
        >
          <div style={{ lineHeight: 1.25 }}>
            <div
              className="abda-display"
              style={{ fontSize: 20, fontWeight: 700, color: ABDA.primary }}
            >
              {meta.title}
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {meta.subtitle}
            </Typography.Text>
          </div>
          <Space size="middle">
            <div style={{ textAlign: 'right', lineHeight: 1.25 }}>
              <div style={{ fontWeight: 600, color: ABDA.ink }}>{user?.displayName}</div>
              <Space size={6} style={{ justifyContent: 'flex-end' }}>
                <Tag
                  style={{
                    margin: 0,
                    border: 'none',
                    background: 'rgba(53,68,99,0.08)',
                    color: ABDA.primary,
                  }}
                >
                  {user?.roleLabel}
                </Tag>
                {user?.isTeacher && (
                  <Tag
                    style={{
                      margin: 0,
                      border: 'none',
                      background: 'rgba(11,138,65,0.12)',
                      color: ABDA.tertiary,
                    }}
                  >
                    Docente
                  </Tag>
                )}
              </Space>
            </div>
            <Avatar
              size={40}
              style={{
                background: ABDA.primary,
                fontWeight: 600,
              }}
            >
              {(user?.displayName ?? '?').slice(0, 1).toUpperCase()}
            </Avatar>
            <Button
              type="text"
              icon={<LogoutOutlined />}
              aria-label="Sair"
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              Sair
            </Button>
          </Space>
        </Header>
        <Content
          className="abda-shell-content"
          style={{ padding: '24px clamp(20px, 3vw, 40px) 48px' }}
        >
          <div className="abda-page" key={location.pathname}>
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}
