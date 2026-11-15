import { useState, type ReactNode } from 'react';
import { api } from '../services/api';
import {
  borrarTokenGuardado,
  guardarToken,
  obtenerSesionGuardada,
  type SesionActual,
} from '../utils/sesion';
import { SesionContexto } from './sesionContexto';

interface ProveedorSesionProps {
  children: ReactNode;
}

interface RespuestaLogin {
  token: string;
}

export function ProveedorSesion({ children }: ProveedorSesionProps) {
  const [sesion, setSesion] = useState<SesionActual | null>(() => obtenerSesionGuardada());

  async function iniciarSesion(nombreUsuario: string, contrasena: string): Promise<void> {
    const respuesta = await api.post<RespuestaLogin>('/auth/login', {
      username: nombreUsuario,
      password: contrasena,
    });
    const nuevaSesion = guardarToken(respuesta.data.token);
    setSesion(nuevaSesion);
  }

  function cerrarSesion(): void {
    borrarTokenGuardado();
    setSesion(null);
  }

  return (
    <SesionContexto.Provider value={{ sesion, iniciarSesion, cerrarSesion }}>
      {children}
    </SesionContexto.Provider>
  );
}
