import {
  BellOutlined,
  FileProtectOutlined,
  LogoutOutlined,
  MenuOutlined,
  ReadOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
  UsergroupAddOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Drawer, Grid, Layout, Menu, Space, Tag, Typography, theme } from 'antd';
import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api/client';
import { BrandMark } from '../components/BrandMark';
import { ABDA } from '../theme/abdaTheme';
import { APP_VERSION } from '../version';

const { Header, Sider, Content } = Layout;
const { useBreakpoint } = Grid;

const TITLES: Record<string, { title: string; subtitle: string }> = {
  '/turmas': {
    title: 'Turmas',
    subtitle: 'Organize aulas, matrículas e chamada do dia.',
  },
  '/turmas/nova': {
    title: 'Nova turma',
    subtitle: 'Cadastre nome, horário e professor responsável.',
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
  '/professores/novo': {
    title: 'Novo professor',
    subtitle: 'Cadastre dados e acesso de quem dá aula.',
  },
  '/professores/editar': {
    title: 'Editar professor',
    subtitle: 'Atualize dados, acesso e informações pessoais.',
  },
  '/usuarios': {
    title: 'Usuários',
    subtitle: 'Coordenação, analistas e vínculo docente.',
  },
  '/avisos': {
    title: 'Avisos',
    subtitle: 'Comunicados WhatsApp para turmas e alunos do seu escopo.',
  },
  '/configuracoes': {
    title: 'Configurações',
    subtitle: 'Integrações e preferências do sistema.',
  },
  '/prestacao-contas': {
    title: 'Prestação de contas',
    subtitle: 'Indicadores, listas, diários, território e pacote de entrega.',
  },
};

export function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const screens = useBreakpoint();
  // undefined = ainda medindo; só trata como mobile quando lg é explicitamente false
  const isMobile = screens.lg === false;
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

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
    ...(api.isStaff
      ? [
          {
            key: '/configuracoes',
            icon: <SettingOutlined />,
            label: <Link to="/configuracoes">Configurações</Link>,
          },
        ]
      : []),
  ];

  const selected =
    [...items]
      .sort((a, b) => b.key.length - a.key.length)
      .find((i) => location.pathname.startsWith(i.key))?.key ?? '/turmas';
  const editStudent = /^\/alunos\/[^/]+\/editar$/.test(location.pathname);
  const editTeacher = /^\/professores\/[^/]+\/editar$/.test(location.pathname);
  const meta =
    (editStudent ? TITLES['/alunos/editar'] : undefined) ??
    (editTeacher ? TITLES['/professores/editar'] : undefined) ??
    TITLES[location.pathname] ??
    TITLES[selected] ??
    TITLES['/turmas'];

  const navMenu = (
    <Menu
      theme="dark"
      mode="inline"
      selectedKeys={[selected]}
      items={items}
      style={{ borderInlineEnd: 0, paddingInline: 8 }}
      onClick={() => setDrawerOpen(false)}
    />
  );

  const brandBlock = (
    <div style={{ padding: '20px 18px 12px' }}>
      <BrandMark variant="white" height={57} />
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
  );

  return (
    <Layout style={{ minHeight: '100vh', background: 'transparent' }}>
      {!isMobile && (
        <Sider
          className="abda-shell-sider"
          width={248}
          style={{ position: 'relative' }}
        >
          {brandBlock}
          {navMenu}
          <div className="abda-shell-sider__version">v{APP_VERSION}</div>
        </Sider>
      )}

      <Drawer
        placement="left"
        open={isMobile && drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={280}
        styles={{
          body: { padding: 0, background: ABDA.primaryDeep },
          header: { display: 'none' },
        }}
        className="abda-shell-drawer"
      >
        <div className="abda-shell-sider" style={{ minHeight: '100%' }}>
          {brandBlock}
          {navMenu}
          <div className="abda-shell-sider__version">v{APP_VERSION}</div>
        </div>
      </Drawer>

      <Layout style={{ background: 'transparent', minWidth: 0, maxWidth: '100%' }}>
        <Header
          className="abda-shell-header"
          style={{
            background: token.colorBgContainer,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            paddingInline: isMobile ? 12 : 28,
            height: isMobile ? 56 : 68,
            lineHeight: isMobile ? '56px' : '68px',
            paddingTop: 'env(safe-area-inset-top)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
            {isMobile && (
              <Button
                type="text"
                icon={<MenuOutlined />}
                aria-label="Abrir menu"
                onClick={() => setDrawerOpen(true)}
              />
            )}
            <div style={{ lineHeight: 1.25, minWidth: 0 }}>
              <div
                className="abda-display"
                style={{
                  fontSize: isMobile ? 17 : 20,
                  fontWeight: 700,
                  color: ABDA.primary,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {meta.title}
              </div>
              {!isMobile && (
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {meta.subtitle}
                </Typography.Text>
              )}
            </div>
          </div>
          <Space size={isMobile ? 'small' : 'middle'} style={{ flexShrink: 0 }}>
            {!isMobile && (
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
            )}
            <Avatar
              size={isMobile ? 32 : 40}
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
              {isMobile ? null : 'Sair'}
            </Button>
          </Space>
        </Header>
        <Content
          className="abda-shell-content"
          style={{
            padding: isMobile ? '16px 12px 40px' : '24px clamp(20px, 3vw, 40px) 48px',
            paddingBottom: 'max(40px, env(safe-area-inset-bottom))',
            minWidth: 0,
            overflowX: 'auto',
          }}
        >
          <div className="abda-page" key={location.pathname}>
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}
