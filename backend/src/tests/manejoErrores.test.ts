import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import multer from 'multer';
import { manejarErrores } from '../middlewares/manejoErrores.middleware.js';

const aplicacion = express();
const procesarJson = express.json({ limit: '64b' });
const procesarArchivo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1 },
}).single('archivo');

aplicacion.use(procesarJson);
aplicacion.post('/json', (_solicitud, respuesta) => respuesta.sendStatus(204));
aplicacion.post('/subida', procesarArchivo, (_solicitud, respuesta) => respuesta.sendStatus(204));
aplicacion.get('/inesperado', (_solicitud, _respuesta, siguiente) => {
  siguiente(new Error('detalle interno que no debe exponerse'));
});
aplicacion.use(manejarErrores);

let servidor: ReturnType<typeof aplicacion.listen>;
let urlBase: string;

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
  urlBase = `http://127.0.0.1:${direccion.port}`;
});

afterAll(async () => {
  if (servidor) {
    await new Promise<void>((resolver, rechazar) => {
      servidor.close((fallo) => (fallo ? rechazar(fallo) : resolver()));
    });
  }
});

describe('Manejo centralizado de errores', () => {
  it('responde 400 para JSON inválido', async () => {
    const respuesta = await fetch(`${urlBase}/json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });

    expect(respuesta.status).toBe(400);
    expect(await respuesta.json()).toEqual({ error: 'El cuerpo de la solicitud no es válido.' });
  });

  it('responde 413 cuando Multer rechaza un archivo por tamaño', async () => {
    const limite = 'limite-prueba';
    const contenido = [
      `--${limite}`,
      'Content-Disposition: form-data; name="archivo"; filename="archivo.txt"',
      'Content-Type: text/plain',
      '',
      'ab',
      `--${limite}--`,
      '',
    ].join('\r\n');
    const respuesta = await fetch(`${urlBase}/subida`, {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${limite}` },
      body: contenido,
    });

    expect(respuesta.status).toBe(413);
    expect(await respuesta.json()).toEqual({
      error: 'El tamaño de la solicitud excede el límite permitido.',
    });
  });

  it('responde 500 genérico y registra errores inesperados', async () => {
    const registro = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const respuesta = await fetch(`${urlBase}/inesperado`);
      const cuerpo = await respuesta.json() as { error: string };

      expect(respuesta.status).toBe(500);
      expect(cuerpo).toEqual({ error: 'Error interno del servidor.' });
      expect(JSON.stringify(cuerpo)).not.toContain('detalle interno');
      expect(registro).toHaveBeenCalledWith(
        'Error inesperado en la API:',
        expect.objectContaining({ message: 'detalle interno que no debe exponerse' }),
      );
    } finally {
      registro.mockRestore();
    }
  });
});