import { query } from '../config/db.js';

export type TipoNodo = 'file' | 'folder';
export type EstadoNodo = 'pending' | 'ready' | 'error' | 'trashed';

export interface Nodo {
  id: number;
  ownerId: number;
  parentId: number | null;
  type: TipoNodo;
  name: string;
  status: EstadoNodo;
}

interface FilaNodo extends Nodo {}

interface NuevoNodo {
  ownerId: number;
  parentId: number | null;
  type: TipoNodo;
  name: string;
  status: EstadoNodo;
}

export async function buscarCarpetaPropietaria(id: number, ownerId: number): Promise<boolean> {
  const resultado = await query(
    `SELECT 1 FROM nodes
     WHERE id = $1 AND owner_id = $2 AND type = 'folder' AND status <> 'trashed'`,
    [id, ownerId],
  );
  return resultado.rowCount === 1;
}

export async function crearNodo(nodo: NuevoNodo): Promise<Nodo> {
  const resultado = await query<FilaNodo>(
    `INSERT INTO nodes (owner_id, parent_id, type, name, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, owner_id AS "ownerId", parent_id AS "parentId", type, name, status`,
    [nodo.ownerId, nodo.parentId, nodo.type, nodo.name, nodo.status],
  );

  const creado = resultado.rows[0];
  if (!creado) throw new Error('No se pudo crear el nodo.');
  return creado;
}
