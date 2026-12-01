import { Navigate, Outlet, Route, Routes } from 'react-router';
import { LoginPage } from '../features/auth/LoginPage';
import { useSession } from '../features/auth/session';
import { TaskDetailPage } from '../features/tasks/TaskDetailPage';
import { TasksPage } from '../features/tasks/TasksPage';
import { NotFoundPage } from './NotFoundPage';

function SignedInOnly() {
  const { data: user } = useSession();
  return user ? <Outlet key={user.id} context={user} /> : <Navigate to="/login" replace />;
}

function SignedOutOnly() {
  const { data: user } = useSession();
  return user ? <Navigate to="/tasks" replace /> : <Outlet />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="/tasks" replace />} />
      <Route element={<SignedOutOnly />}>
        <Route path="login" element={<LoginPage />} />
      </Route>
      <Route element={<SignedInOnly />}>
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tasks/:id" element={<TaskDetailPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
