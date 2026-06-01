import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import Login from './pages/Login';
import AppLayout from './components/AppLayout';
import LibraryView from './pages/LibraryView';
import Reader from './pages/Reader';
import { Spinner } from './components/ui/Spinner';

function Protected({ children }: { children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner label="Loading your library…" />
      </div>
    );
  }
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user, loading } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={
          loading ? (
            <div className="flex h-full items-center justify-center">
              <Spinner />
            </div>
          ) : user ? (
            <Navigate to="/" replace />
          ) : (
            <Login />
          )
        }
      />
      <Route
        path="/read/:paperId"
        element={
          <Protected>
            <Reader />
          </Protected>
        }
      />
      <Route
        path="/"
        element={
          <Protected>
            <AppLayout />
          </Protected>
        }
      >
        <Route index element={<Navigate to="/all" replace />} />
        <Route path="all" element={<LibraryView scope="all" />} />
        <Route path="w/:workspaceId" element={<LibraryView scope="workspace" />} />
        <Route path="*" element={<Navigate to="/all" replace />} />
      </Route>
    </Routes>
  );
}
