import {
  buscarCarpetaPropietaria,
  crearNodo as insertarNodo,
  type EstadoNodo,
  type Nodo,
  type TipoNodo,
} from '../repositories/nodes.repository.js';

export class NombreNodoDuplicadoError extends Error {}

export class CarpetaPadreInvalidaError extends Error {}

interface NuevoNodo {
  ownerId: number;
  parentId: number | null;
  type: TipoNodo;
  name: string;
  status: EstadoNodo;
}

export async function crearNodo(nodo: NuevoNodo): Promise<Nodo> {
  if (nodo.parentId !== null && !(await buscarCarpetaPropietaria(nodo.parentId, nodo.ownerId))) {
    throw new CarpetaPadreInvalidaError();
  }

  try {
    return await insertarNodo(nodo);
  } catch (fallo) {
    if (
      fallo instanceof Error
      && 'code' in fallo
      && fallo.code === '23505'
      && 'constraint' in fallo
      && fallo.constraint === 'nodes_owner_parent_name_unique_idx'
    ) {
      throw new NombreNodoDuplicadoError();
    }
    throw fallo;
  }
}
