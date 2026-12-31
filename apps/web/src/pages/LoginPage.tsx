import { Alert, Button, Form, Input, Typography } from 'antd';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { BrandMark, ProductWordmark } from '../components/BrandMark';
import { ABDA } from '../theme/abdaTheme';
import { APP_VERSION } from '../version';

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/turmas" replace />;

  return (
    <div
      className="abda-login"
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.15fr) minmax(320px, 440px)',
      }}
    >
      <section
        style={{
          position: 'relative',
          overflow: 'hidden',
          background: `
            radial-gradient(ellipse 80% 60% at 20% 80%, rgba(11, 138, 65, 0.22), transparent 55%),
            radial-gradient(ellipse 70% 50% at 90% 10%, rgba(250, 192, 51, 0.28), transparent 50%),
            linear-gradient(145deg, ${ABDA.primaryDeep} 0%, ${ABDA.primary} 48%, #1a2438 100%)
          `,
          padding: 'clamp(32px, 6vw, 72px)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          color: '#fff',
        }}
      >
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            opacity: 0.07,
            backgroundImage:
              'repeating-linear-gradient(-18deg, transparent, transparent 18px, #fff 18px, #fff 19px)',
          }}
        />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <BrandMark variant="white" height={89} />
        </div>
        <div style={{ position: 'relative', zIndex: 1, maxWidth: 480 }}>
          <ProductWordmark light />
          <Typography.Title
            level={1}
            className="abda-serif"
            style={{
              color: '#fff',
              fontWeight: 700,
              fontSize: 'clamp(1.75rem, 3.6vw, 2.6rem)',
              lineHeight: 1.2,
              margin: '20px 0 12px',
            }}
          >
            Musicalizar - Instituto Abda
          </Typography.Title>
          <Typography.Paragraph
            style={{
              color: 'rgba(255,255,255,0.78)',
              fontSize: 17,
              marginBottom: 0,
              maxWidth: 360,
            }}
          >
            Gestão acadêmica da escola de música — turmas, chamada e acompanhamento em um só lugar.
          </Typography.Paragraph>
        </div>
        <Typography.Text style={{ position: 'relative', zIndex: 1, color: 'rgba(255,255,255,0.45)' }}>
          v{APP_VERSION} ·{' '}
          <Link to="/transparencia" style={{ color: 'rgba(255,255,255,0.75)' }}>
            Transparência
          </Link>
        </Typography.Text>
      </section>

      <section
        className="abda-login__panel"
        style={{
          background: 'rgba(255,255,255,0.97)',
          display: 'flex',
          alignItems: 'center',
          padding: 'clamp(28px, 5vw, 48px)',
        }}
      >
        <div style={{ width: '100%' }}>
          <Typography.Title
            level={3}
            style={{ marginTop: 0, marginBottom: 4, color: ABDA.primary, fontFamily: 'var(--font-display)' }}
          >
            Entrar
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 24 }}>
            Use o e-mail institucional da escola.
          </Typography.Paragraph>
          {error && (
            <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />
          )}
          <Form
            layout="vertical"
            requiredMark={false}
            onFinish={async (values: { email: string; password: string }) => {
              setLoading(true);
              setError(null);
              try {
                await login(values.email.trim(), values.password);
                navigate('/turmas');
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Falha no login');
              } finally {
                setLoading(false);
              }
            }}
          >
            <Form.Item
              name="email"
              label="E-mail"
              rules={[{ required: true, type: 'email', message: 'E-mail inválido' }]}
            >
              <Input size="large" autoComplete="username" placeholder="voce@abda.org" />
            </Form.Item>
            <Form.Item
              name="password"
              label="Senha"
              rules={[{ required: true, message: 'Informe a senha' }]}
            >
              <Input.Password size="large" autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" size="large" block loading={loading}>
              Continuar
            </Button>
          </Form>
        </div>
      </section>

      <style>{`
        @media (max-width: 860px) {
          .abda-login {
            grid-template-columns: 1fr !important;
          }
          .abda-login > section:first-child {
            min-height: 42vh;
          }
        }
      `}</style>
    </div>
  );
}
