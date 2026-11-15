import { query } from '../config/db.js';

export interface Usuario {
  id: number;
  nombreUsuario: string;
  hashContrasena: string;
}

interface FilaUsuario {
  id: number;
  nombre_usuario: string;
  hash_contrasena: string;
}

export async function crearUsuario(nombreUsuario: string, hashContrasena: string): Promise<Usuario | null> {
  const resultado = await query<FilaUsuario>(
    `INSERT INTO users (username, password_hash)
     VALUES ($1, $2)
     ON CONFLICT (username) DO NOTHING
     RETURNING id, username AS nombre_usuario, password_hash AS hash_contrasena`,
    [nombreUsuario, hashContrasena],
  );
  const fila = resultado.rows[0];
  return fila
    ? { id: fila.id, nombreUsuario: fila.nombre_usuario, hashContrasena: fila.hash_contrasena }
    : null;
}

export async function buscarUsuarioPorNombre(nombreUsuario: string): Promise<Usuario | null> {
  const resultado = await query<FilaUsuario>(
    'SELECT id, username AS nombre_usuario, password_hash AS hash_contrasena FROM users WHERE username = $1',
    [nombreUsuario],
  );
  const fila = resultado.rows[0];
  return fila
    ? { id: fila.id, nombreUsuario: fila.nombre_usuario, hashContrasena: fila.hash_contrasena }
    : null;
}
