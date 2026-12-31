import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { AppShell } from './layout/AppShell';
import { AccountabilityPage } from './pages/AccountabilityPage';
import { ClassCreatePage } from './pages/ClassCreatePage';
import { ClassesPage } from './pages/ClassesPage';
import { LoginPage } from './pages/LoginPage';
import { NoticesPage } from './pages/NoticesPage';
import { PublicTransparencyPage } from './pages/PublicTransparencyPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { StudentCreatePage } from './pages/StudentCreatePage';
import { StudentsPage } from './pages/StudentsPage';
import { TeachersPage } from './pages/TeachersPage';
import { TeacherFormPage } from './pages/teachers/TeacherFormPage';
import { UsersPage } from './pages/UsersPage';
import { api } from './api/client';

function Private({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function StaffOnly({ children }: { children: ReactNode }) {
  if (!api.isStaff) return <Navigate to="/turmas" replace />;
  return children;
}

function AnalystOnly({ children }: { children: ReactNode }) {
  if (!api.isSystemAnalyst) return <Navigate to="/turmas" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/transparencia" element={<PublicTransparencyPage />} />
      <Route
        path="/"
        element={
          <Private>
            <AppShell />
          </Private>
        }
      >
        <Route index element={<Navigate to="/turmas" replace />} />
        <Route path="turmas" element={<ClassesPage />} />
        <Route path="turmas/nova" element={<ClassCreatePage />} />
        <Route path="alunos" element={<StudentsPage />} />
        <Route path="alunos/novo" element={<StudentCreatePage />} />
        <Route path="alunos/:studentId/editar" element={<StudentCreatePage />} />
        <Route
          path="professores"
          element={
            <StaffOnly>
              <TeachersPage />
            </StaffOnly>
          }
        />
        <Route
          path="professores/novo"
          element={
            <StaffOnly>
              <TeacherFormPage />
            </StaffOnly>
          }
        />
        <Route
          path="professores/:teacherId/editar"
          element={
            <StaffOnly>
              <TeacherFormPage />
            </StaffOnly>
          }
        />
        <Route
          path="usuarios"
          element={
            <AnalystOnly>
              <UsersPage />
            </AnalystOnly>
          }
        />
        <Route
          path="configuracoes"
          element={
            <StaffOnly>
              <SettingsPage />
            </StaffOnly>
          }
        />
        <Route path="avisos" element={<NoticesPage />} />
        <Route path="prestacao-contas" element={<AccountabilityPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
