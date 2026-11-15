import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSesion } from '../context/useSesion';

export function RutaProtegida() {
  const { sesion } = useSesion();
  const ubicacion = useLocation();

  if (!sesion) {
    return <Navigate to="/login" replace state={{ desde: ubicacion }} />;
  }

  return <Outlet />;
}
