import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const autenticarUsuario: RequestHandler = (solicitud, respuesta, siguiente) => {
  const [tipo, token, ...resto] = solicitud.get('authorization')?.split(' ') ?? [];
  if (tipo?.toLowerCase() !== 'bearer' || !token || resto.length > 0) {
    respuesta.status(401).json({ error: 'Se requiere un token de autenticación válido.' });
    return;
  }

  let afirmaciones: string | jwt.JwtPayload;
  try {
    afirmaciones = jwt.verify(token, env.secretoJwt);
  } catch {
    respuesta.status(401).json({ error: 'El token de autenticación no es válido o ha expirado.' });
    return;
  }

  if (
    typeof afirmaciones === 'string'
    || typeof afirmaciones.userId !== 'number'
    || !Number.isInteger(afirmaciones.userId)
    || afirmaciones.userId <= 0
    || typeof afirmaciones.username !== 'string'
    || !afirmaciones.username.trim()
  ) {
    respuesta.status(401).json({ error: 'El token de autenticación no identifica a un usuario.' });
    return;
  }

  respuesta.locals.userId = afirmaciones.userId;
  respuesta.locals.username = afirmaciones.username;
  siguiente();
};
