import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { query } from '../config/db.js';
import { listNodes } from '../repositories/drive.repository.js';

jest.mock('../config/db.js', () => ({
  query: jest.fn(),
  pool: {},
}));

const queryMock = jest.mocked(query);

afterEach(() => {
  queryMock.mockReset();
});

describe('repositorio de Drive', () => {
  it('lista comparticiones raíz y luego sus hijos con permisos heredados', async () => {
    queryMock.mockResolvedValue({ rows: [], rowCount: 0 } as never);

    await listNodes(7, null, true);
    const [sharedSql, sharedParams] = queryMock.mock.calls[0] ?? [];
    expect(sharedSql).toContain('EXISTS (SELECT 1 FROM shares s WHERE s.node_id = n.id AND s.user_id = $1)');
    expect(sharedParams).toEqual([7]);

    await listNodes(7, 9, false);
    const [childrenSql, childrenParams] = queryMock.mock.calls[1] ?? [];
    expect(childrenSql).toContain('n.parent_id IS NOT DISTINCT FROM $2');
    expect(childrenSql).toContain('WITH RECURSIVE ancestors AS');
    expect(childrenParams).toEqual([7, 9]);
  });
});
