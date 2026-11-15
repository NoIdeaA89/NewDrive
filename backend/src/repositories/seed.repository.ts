import { query } from '../config/db.js';

interface IdUsuario {
  id: number;
}

export async function insertarUsuarioSemilla(
  nombreUsuario: string,
  hashContrasena: string,
): Promise<number> {
  await query(
    `INSERT INTO users (username, password_hash)
     VALUES ($1, $2)
     ON CONFLICT (username) DO NOTHING`,
    [nombreUsuario, hashContrasena],
  );

  const resultado = await query<IdUsuario>(
    'SELECT id FROM users WHERE username = $1',
    [nombreUsuario],
  );
  const usuario = resultado.rows[0];
  if (!usuario) throw new Error(`No se pudo obtener el usuario semilla ${nombreUsuario}.`);
  return usuario.id;
}

export async function insertarCarpetaSemilla(idUsuario: number, nombreCarpeta: string): Promise<void> {
  await query(
    `INSERT INTO nodes (owner_id, type, name)
     SELECT $1, 'folder', $2
     WHERE NOT EXISTS (
       SELECT 1 FROM nodes
       WHERE owner_id = $1 AND parent_id IS NULL AND type = 'folder' AND name = $2
     )`,
    [idUsuario, nombreCarpeta],
  );
}
