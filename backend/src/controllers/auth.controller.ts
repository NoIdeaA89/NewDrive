import type { RequestHandler } from 'express';
import {
  CredencialesInvalidasError,
  EXPIRACION_TOKEN_SEGUNDOS,
  iniciarSesionUsuario,
  NombreUsuarioExistenteError,
  registrarUsuario,
} from '../services/auth.service.js';

function obtenerCredenciales(cuerpo: unknown): { nombreUsuario: string; contrasena: string } | null {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) return null;

  const { username, password } = cuerpo as Record<string, unknown>;
  if (typeof username !== 'string' || typeof password !== 'string') return null;

  const nombreUsuario = username.trim();
  if (!nombreUsuario || !password || Buffer.byteLength(password, 'utf8') > 72) return null;

  return { nombreUsuario, contrasena: password };
}

export const registrar: RequestHandler = async (solicitud, respuesta, siguiente) => {
  const credenciales = obtenerCredenciales(solicitud.body);
  if (!credenciales) {
    respuesta.status(400).json({ error: 'Se requieren nombre de usuario y contraseña válida.' });
    return;
  }

  try {
    const usuario = await registrarUsuario(credenciales.nombreUsuario, credenciales.contrasena);
    respuesta.status(201).json({
      user: { id: usuario.id, username: usuario.nombreUsuario },
    });
  } catch (fallo) {
    if (fallo instanceof NombreUsuarioExistenteError) {
      respuesta.status(409).json({ error: 'El nombre de usuario ya existe.' });
      return;
    }
    siguiente(fallo);
  }
};

export const iniciarSesion: RequestHandler = async (solicitud, respuesta, siguiente) => {
  const credenciales = obtenerCredenciales(solicitud.body);
  if (!credenciales) {
    respuesta.status(400).json({ error: 'Se requieren nombre de usuario y contraseña válida.' });
    return;
  }

  try {
    const tokenJwt = await iniciarSesionUsuario(credenciales.nombreUsuario, credenciales.contrasena);
    respuesta.json({ token: tokenJwt, expiresIn: EXPIRACION_TOKEN_SEGUNDOS });
  } catch (fallo) {
    if (fallo instanceof CredencialesInvalidasError) {
      respuesta.status(401).json({ error: 'Nombre de usuario o contraseña incorrectos.' });
      return;
    }
    siguiente(fallo);
  }
};
