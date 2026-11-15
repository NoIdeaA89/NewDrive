import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import jwt from 'jsonwebtoken';

interface NodoPrueba {
  id: number;
  ownerId: number;
  parentId: number | null;
  type: 'file' | 'folder';
  name: string;
  status: 'pending' | 'ready' | 'error' | 'trashed';
}

jest.mock('../repositories/nodes.repository.js', () => {
  const nodos: NodoPrueba[] = [];
  let siguienteId = 1;

  return {
    nodos,
    limpiarNodos: () => {
      nodos.length = 0;
      siguienteId = 1;
    },
    async buscarCarpetaPropietaria(id: number, ownerId: number) {
      return nodos.some((nodo) => nodo.id === id && nodo.ownerId === ownerId && nodo.type === 'folder');
    },
    async crearNodo(nodo: Omit<NodoPrueba, 'id'>) {
      const conflicto = nodos.some((existente) => (
        existente.ownerId === nodo.ownerId
        && existente.parentId === nodo.parentId
        && existente.name === nodo.name
        && !(existente.type === 'file' && existente.status === 'error')
        && !(nodo.type === 'file' && nodo.status === 'error')
      ));

      if (conflicto) {
        throw Object.assign(new Error('duplicate node name'), {
          code: '23505',
          constraint: 'nodes_owner_parent_name_unique_idx',
        });
      }

      const creado = { ...nodo, id: siguienteId++ };
      nodos.push(creado);
      return creado;
    },
  };
});

import rutasNodos from '../routes/nodes.routes.js';

const repositorio = jest.requireMock('../repositories/nodes.repository.js') as {
  nodos: NodoPrueba[];
  limpiarNodos(): void;
};

const aplicacion = express();
aplicacion.use(express.json());
aplicacion.use('/api/nodes', rutasNodos);

let servidor: ReturnType<typeof aplicacion.listen>;
let urlNodos: string;

beforeAll(async () => {
  servidor = aplicacion.listen(0, '127.0.0.1');
  await new Promise<void>((resolver, rechazar) => {
    servidor.once('listening', resolver);
    servidor.once('error', rechazar);
  });

  const direccion = servidor.address();
  if (!direccion || typeof direccion === 'string') {
    throw new Error('No se pudo obtener el puerto del servidor de pruebas.');
  }
  urlNodos = `http://127.0.0.1:${direccion.port}/api/nodes`;
});

afterAll(async () => {
  if (servidor) {
    await new Promise<void>((resolver, rechazar) => {
      servidor.close((fallo) => (fallo ? rechazar(fallo) : resolver()));
    });
  }
});

beforeEach(() => {
  repositorio.limpiarNodos();
});

function crearToken(idUsuario: number): string {
  return jwt.sign({ userId: idUsuario, username: `usuario-${idUsuario}` }, 'secreto-de-prueba');
}

async function solicitarCrearNodo(
  token: string | null,
  datos: Record<string, unknown>,
): Promise<Response> {
  const encabezados: Record<string, string> = { 'content-type': 'application/json' };
  if (token) encabezados.authorization = `Bearer ${token}`;

  return fetch(urlNodos, {
    method: 'POST',
    headers: encabezados,
    body: JSON.stringify(datos),
  });
}

describe('API de nodos', () => {
  it('requiere un JWT para crear nodos', async () => {
    const respuesta = await solicitarCrearNodo(null, { name: 'Documentos', type: 'folder' });
    expect(respuesta.status).toBe(401);
  });

  it('responde 409 por nombres duplicados en la raíz y en la misma carpeta', async () => {
    const token = crearToken(1);
    expect((await solicitarCrearNodo(token, { name: 'Fotos', type: 'folder' })).status).toBe(201);
    expect((await solicitarCrearNodo(token, { name: 'Fotos', type: 'folder' })).status).toBe(409);

    const respuestaCarpeta = await solicitarCrearNodo(token, { name: 'Documentos', type: 'folder' });
    const carpeta = await respuestaCarpeta.json() as { node: NodoPrueba };
    const nodoAnidado = { name: 'informe.pdf', type: 'file', parentId: carpeta.node.id };

    expect((await solicitarCrearNodo(token, nodoAnidado)).status).toBe(201);
    expect((await solicitarCrearNodo(token, nodoAnidado)).status).toBe(409);
  });

  it('permite el mismo nombre a dueños diferentes', async () => {
    const datos = { name: 'Fotos', type: 'folder' };

    expect((await solicitarCrearNodo(crearToken(1), datos)).status).toBe(201);
    expect((await solicitarCrearNodo(crearToken(2), datos)).status).toBe(201);
  });

  it('un archivo en estado error no bloquea el nombre', async () => {
    const token = crearToken(1);
    const datos = { name: 'informe.pdf', type: 'file' };

    expect((await solicitarCrearNodo(token, { ...datos, status: 'error' })).status).toBe(201);
    expect((await solicitarCrearNodo(token, datos)).status).toBe(201);
    expect((await solicitarCrearNodo(token, datos)).status).toBe(409);
  });

  it('no permite usar como padre una carpeta de otro usuario', async () => {
    const creada = await solicitarCrearNodo(crearToken(1), { name: 'Privada', type: 'folder' });
    const { node } = await creada.json() as { node: NodoPrueba };

    const respuesta = await solicitarCrearNodo(crearToken(2), {
      name: 'Archivo',
      type: 'file',
      parentId: node.id,
    });
    expect(respuesta.status).toBe(400);
  });
});
