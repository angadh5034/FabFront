import { Navigate } from 'react-router-dom';
import { PhotoManagerDashboardSkeleton } from './HomeGallerySkeleton';
import { useAuth } from '../context/AuthContext';

/**
 * Protects admin-only routes from unauthenticated or non-admin navigation.
 * Authoritative enforcement also happens on every Spring Security backend endpoint.
 */
function ProtectedAdminRoute({ children }) {
  const { user, isAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="pm-page" style={{ paddingTop: '110px' }}>
        <PhotoManagerDashboardSkeleton />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default ProtectedAdminRoute;
