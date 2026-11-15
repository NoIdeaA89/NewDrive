import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import {
  buscarUsuarioPorNombre,
  crearUsuario,
  type Usuario,
} from '../repositories/auth.repository.js';

const RONDAS_SALT = 12;
export const EXPIRACION_TOKEN_SEGUNDOS = 3600;

export class NombreUsuarioExistenteError extends Error {}

export class CredencialesInvalidasError extends Error {}

export async function registrarUsuario(
  nombreUsuario: string,
  contrasena: string,
): Promise<Omit<Usuario, 'hashContrasena'>> {
  const hashContrasena = await bcrypt.hash(contrasena, RONDAS_SALT);
  const usuario = await crearUsuario(nombreUsuario, hashContrasena);
  if (!usuario) throw new NombreUsuarioExistenteError();
  return { id: usuario.id, nombreUsuario: usuario.nombreUsuario };
}

export async function iniciarSesionUsuario(
  nombreUsuario: string,
  contrasena: string,
): Promise<string> {
  const usuario = await buscarUsuarioPorNombre(nombreUsuario);
  if (!usuario || !(await bcrypt.compare(contrasena, usuario.hashContrasena))) {
    throw new CredencialesInvalidasError();
  }

  return jwt.sign(
    { userId: usuario.id, username: usuario.nombreUsuario },
    env.secretoJwt,
    { expiresIn: EXPIRACION_TOKEN_SEGUNDOS },
  );
}
