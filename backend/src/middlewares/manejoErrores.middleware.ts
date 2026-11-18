import type { ErrorRequestHandler } from 'express';
import { DriveError } from '../services/drive.service.js';

interface ErrorHttp extends Error {
  type?: unknown;
  code?: unknown;
}

function esErrorHttp(fallo: unknown): fallo is ErrorHttp {
  return fallo instanceof Error;
}

export const manejarErrores: ErrorRequestHandler = (fallo, _solicitud, respuesta, siguiente) => {
  if (respuesta.headersSent) {
    siguiente(fallo);
    return;
  }

  if (esErrorHttp(fallo)) {
    if (fallo instanceof DriveError) {
      respuesta.status(fallo.status).json({error: fallo.message});
      return;
    }
    if (fallo.code === '23505') {
      respuesta.status(409).json({error: 'Ya existe un archivo o carpeta con ese nombre.'});
      return;
    }
    if (fallo.type === 'entity.parse.failed') {
      respuesta.status(400).json({ error: 'El cuerpo de la solicitud no es válido.' });
      return;
    }

    if (fallo.type === 'entity.too.large' || fallo.code === 'LIMIT_FILE_SIZE') {
      respuesta.status(413).json({ error: 'El tamaño de la solicitud excede el límite permitido.' });
      return;
    }

    if (typeof fallo.code === 'string' && fallo.code.startsWith('LIMIT_')) {
      respuesta.status(400).json({ error: 'La subida del archivo no es válida.' });
      return;
    }
  }

  console.error('Error inesperado en la API:', fallo);
  respuesta.status(500).json({ error: 'Error interno del servidor.' });
};
