import { createContext } from 'react';
import type { SesionActual } from '../utils/sesion';

export interface ContextoSesion {
  sesion: SesionActual | null;
  iniciarSesion: (nombreUsuario: string, contrasena: string) => Promise<void>;
  cerrarSesion: () => void;
}

export const SesionContexto = createContext<ContextoSesion | undefined>(undefined);
