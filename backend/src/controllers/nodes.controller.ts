import type { RequestHandler } from 'express';
import {
  CarpetaPadreInvalidaError,
  crearNodo,
  NombreNodoDuplicadoError,
} from '../services/nodes.service.js';
import type { EstadoNodo, TipoNodo } from '../repositories/nodes.repository.js';

interface DatosNodo {
  name: string;
  parentId: number | null;
  type: TipoNodo;
  status: EstadoNodo;
}

function esEstadoNodo(estado: unknown): estado is EstadoNodo {
  return estado === 'pending' || estado === 'ready' || estado === 'error' || estado === 'trashed';
}

function obtenerDatosNodo(cuerpo: unknown): DatosNodo | null {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) return null;

  const datos = cuerpo as Record<string, unknown>;
  if (typeof datos.name !== 'string' || !datos.name.trim()) return null;
  if (datos.type !== 'file' && datos.type !== 'folder') return null;

  const parentId = datos.parentId ?? null;
  if (parentId !== null && (
    typeof parentId !== 'number'
    || !Number.isInteger(parentId)
    || parentId <= 0
  )) {
    return null;
  }

  const estado = datos.status ?? (datos.type === 'folder' ? 'ready' : 'pending');
  if (!esEstadoNodo(estado) || (datos.type === 'folder' && estado === 'error')) return null;

  return {
    name: datos.name.trim(),
    parentId,
    type: datos.type,
    status: estado,
  };
}

export const crear: RequestHandler = async (solicitud, respuesta, siguiente) => {
  const datos = obtenerDatosNodo(solicitud.body);
  if (!datos) {
    respuesta.status(400).json({ error: 'Los datos del nodo no son válidos.' });
    return;
  }

  try {
    const nodo = await crearNodo({ ...datos, ownerId: respuesta.locals.usuarioId });
    respuesta.status(201).json({ node: nodo });
  } catch (fallo) {
    if (fallo instanceof NombreNodoDuplicadoError) {
      respuesta.status(409).json({ error: 'Ya existe un nodo con ese nombre en esta carpeta.' });
      return;
    }
    if (fallo instanceof CarpetaPadreInvalidaError) {
      respuesta.status(400).json({ error: 'La carpeta padre no existe o no pertenece al usuario.' });
      return;
    }
    siguiente(fallo);
  }
};
