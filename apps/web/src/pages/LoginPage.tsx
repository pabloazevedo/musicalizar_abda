import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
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
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: `linear-gradient(160deg, ${ABDA.primary} 0%, #1f2a3d 55%, #0f1724 100%)`,
        padding: 24,
      }}
    >
      <Card style={{ width: 400, maxWidth: '100%' }}>
        <Typography.Title level={3} style={{ color: ABDA.primary, marginTop: 0 }}>
          Musicalizar - Abda
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          Gestão acadêmica · v{APP_VERSION}
        </Typography.Paragraph>
        {error && (
          <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />
        )}
        <Form
          layout="vertical"
          initialValues={{
            email: 'coord@musicalizar.abda',
            password: 'Coord123!',
          }}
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
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item
            name="password"
            label="Senha"
            rules={[{ required: true, message: 'Informe a senha' }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>
            Entrar
          </Button>
        </Form>
      </Card>
    </div>
  );
}
