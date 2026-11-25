import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { getNode, moveNode, type DriveNode } from '../repositories/drive.repository.js';
import { move } from '../services/drive.service.js';

jest.mock('../repositories/drive.repository.js', () => ({
  getNode: jest.fn(),
  moveNode: jest.fn(),
}));

const getNodeMock = jest.mocked(getNode);
const moveNodeMock = jest.mocked(moveNode);

function node(overrides: Partial<DriveNode> = {}): DriveNode {
  return {
    id: 4,
    ownerId: 1,
    parentId: null,
    type: 'file',
    name: 'reporte.pdf',
    status: 'ready',
    size: 10,
    mime: 'application/pdf',
    s3Key: '1/4/report',
    role: 'owner',
    ...overrides,
  };
}

afterEach(() => {
  getNodeMock.mockReset();
  moveNodeMock.mockReset();
});

describe('movimiento de archivos', () => {
  it('mueve un archivo listo a una carpeta editable del mismo propietario', async () => {
    const archivo = node();
    const carpeta = node({id: 9, type: 'folder', name: 'Documentos'});
    getNodeMock
      .mockResolvedValueOnce(archivo)
      .mockResolvedValueOnce(carpeta)
      .mockResolvedValueOnce({...archivo, parentId: carpeta.id});
    moveNodeMock.mockResolvedValue(true);

    await expect(move(archivo.id, 1, carpeta.id)).resolves.toMatchObject({
      id: archivo.id,
      parentId: carpeta.id,
    });
    expect(moveNodeMock).toHaveBeenCalledWith(archivo.id, carpeta.id);
  });

  it('rechaza mover archivos a carpetas de otro propietario', async () => {
    getNodeMock
      .mockResolvedValueOnce(node())
      .mockResolvedValueOnce(node({id: 9, ownerId: 2, type: 'folder'}));

    await expect(move(4, 1, 9)).rejects.toMatchObject({status: 409});
    expect(moveNodeMock).not.toHaveBeenCalled();
  });

  it('rechaza mover carpetas', async () => {
    getNodeMock.mockResolvedValueOnce(node({type: 'folder'}));

    await expect(move(4, 1, 9)).rejects.toMatchObject({status: 400});
    expect(moveNodeMock).not.toHaveBeenCalled();
  });
});
