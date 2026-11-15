import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';

interface UsuarioPrueba {
  id: number;
  nombreUsuario: string;
  hashContrasena: string;
}

jest.mock('../repositories/auth.repository.js', () => {
  const usuarios = new Map<string, UsuarioPrueba>();
  let siguienteId = 1;

  return {
    usuarios,
    limpiarUsuarios: () => {
      usuarios.clear();
      siguienteId = 1;
    },
    async crearUsuario(nombreUsuario: string, hashContrasena: string) {
      if (usuarios.has(nombreUsuario)) return null;

      const usuario = { id: siguienteId++, nombreUsuario, hashContrasena };
      usuarios.set(nombreUsuario, usuario);
      return usuario;
    },
    async buscarUsuarioPorNombre(nombreUsuario: string) {
      return usuarios.get(nombreUsuario) ?? null;
    },
  };
});

import rutasAutenticacion from '../routes/auth.routes.js';

const repositorio = jest.requireMock('../repositories/auth.repository.js') as {
  usuarios: Map<string, UsuarioPrueba>;
  limpiarUsuarios(): void;
};

const aplicacion = express();
aplicacion.use(express.json());
aplicacion.use('/api/auth', rutasAutenticacion);

let servidor: ReturnType<typeof aplicacion.listen>;
let urlAutenticacion: string;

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
  urlAutenticacion = `http://127.0.0.1:${direccion.port}/api/auth`;
});

afterAll(async () => {
  if (servidor) {
    await new Promise<void>((resolver, rechazar) => {
      servidor.close((fallo) => (fallo ? rechazar(fallo) : resolver()));
    });
  }
});

beforeEach(() => {
  repositorio.limpiarUsuarios();
});

async function solicitarAutenticacion(
  ruta: 'register' | 'login',
  credenciales: { username: string; password: string },
): Promise<Response> {
  return fetch(`${urlAutenticacion}/${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credenciales),
  });
}

describe('API de autenticación', () => {
  it('registra usuarios y almacena la contraseña con bcrypt', async () => {
    const nombreUsuario = 'ana';
    const contrasena = 'ClaveSegura123!';

    const respuesta = await solicitarAutenticacion('register', {
      username: nombreUsuario,
      password: contrasena,
    });

    expect(respuesta.status).toBe(201);
    expect(await respuesta.json()).toEqual({ user: { id: 1, username: nombreUsuario } });

    const usuario = repositorio.usuarios.get(nombreUsuario);
    expect(usuario).toBeDefined();
    expect(usuario?.hashContrasena).not.toBe(contrasena);
    await expect(bcrypt.compare(contrasena, usuario!.hashContrasena)).resolves.toBe(true);
  });

  it('responde 409 cuando el nombre de usuario ya está registrado', async () => {
    const credenciales = { username: 'ana', password: 'ClaveSegura123!' };

    expect((await solicitarAutenticacion('register', credenciales)).status).toBe(201);
    expect((await solicitarAutenticacion('register', credenciales)).status).toBe(409);
    expect(repositorio.usuarios.size).toBe(1);
  });

  it('emite un JWT firmado con expiración y rechaza credenciales inválidas', async () => {
    const credenciales = { username: 'ana', password: 'ClaveSegura123!' };
    await solicitarAutenticacion('register', credenciales);

    const respuestaInvalida = await solicitarAutenticacion('login', {
      ...credenciales,
      password: 'incorrecta',
    });
    expect(respuestaInvalida.status).toBe(401);

    const respuesta = await solicitarAutenticacion('login', credenciales);
    expect(respuesta.status).toBe(200);
    const sesion = await respuesta.json() as { token: string; expiresIn: number };
    expect(sesion.expiresIn).toBe(3600);

    const afirmaciones = jwt.verify(sesion.token, 'secreto-de-prueba');
    expect(typeof afirmaciones).not.toBe('string');
    if (typeof afirmaciones === 'string') throw new Error('El JWT no contiene afirmaciones.');
    expect(afirmaciones).toMatchObject({ userId: 1, username: credenciales.username });
    expect(afirmaciones.exp! - afirmaciones.iat!).toBe(3600);
  });
});