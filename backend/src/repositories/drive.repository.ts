import { query, pool } from '../config/db.js';

export interface DriveNode {
  id: number; ownerId: number; parentId: number | null;
  type: 'file' | 'folder'; name: string; status: string;
  size: number; mime: string | null; s3Key: string | null;
  role: 'owner' | 'edit' | 'read';
}
const fields = `n.id, n.owner_id AS "ownerId", n.parent_id AS "parentId", n.type,
 n.name, n.status, n.size::float8 AS size, n.mime, n.s3_key AS "s3Key"`;
const access = `CASE WHEN n.owner_id = $1 THEN 'owner' ELSE (
 WITH RECURSIVE ancestors AS (
   SELECT id, parent_id FROM nodes WHERE id = n.id
   UNION ALL SELECT p.id, p.parent_id FROM nodes p JOIN ancestors a ON p.id = a.parent_id
 ) SELECT CASE WHEN bool_or(s.role = 'edit') THEN 'edit'
               WHEN count(*) > 0 THEN 'read' END
 FROM shares s JOIN ancestors a ON a.id = s.node_id WHERE s.user_id = $1
 ) END`;
export async function getNode(id: number, userId: number): Promise<DriveNode | undefined> {
  return (await query<DriveNode>(`SELECT ${fields}, ${access} AS role FROM nodes n
    WHERE n.id = $2 AND n.status <> 'trashed'`, [userId, id])).rows.find(n => n.role);
}
export async function listNodes(userId: number, parentId: number | null, shared: boolean) {
  return (await query<DriveNode>(`SELECT ${fields}, ${access} AS role FROM nodes n
    WHERE n.status <> 'trashed' AND ${shared
      ? 'EXISTS (SELECT 1 FROM shares s WHERE s.node_id = n.id AND s.user_id = $1)'
      : 'n.parent_id IS NOT DISTINCT FROM $2 AND ($2 IS NOT NULL OR n.owner_id = $1)'}
    ORDER BY n.type DESC, lower(n.name), n.id`, shared ? [userId] : [userId, parentId])).rows.filter(n => n.role);
}
export async function insertNode(owner: number, parent: number | null, name: string, type: string) {
  return (await query<{id: number}>(`INSERT INTO nodes (owner_id,parent_id,name,type,status)
    VALUES ($1,$2,$3,$4,$5) RETURNING id`, [owner,parent,name,type,type === 'folder' ? 'ready' : 'pending'])).rows[0]!.id;
}
export async function renameNode(id: number, name: string) {
  await query('UPDATE nodes SET name=$2 WHERE id=$1', [id,name]);
}
export async function moveNode(id: number, parentId: number) {
  return (await query(`UPDATE nodes SET parent_id=$2
    WHERE id=$1 AND type='file' AND status <> 'trashed' RETURNING id`,[id,parentId])).rowCount === 1;
}
export async function stageUpload(id: number, size: number, mime: string, key: string) {
  return (await query(`UPDATE nodes SET size=$2,mime=$3,s3_key=$4
    WHERE id=$1 AND status='pending' AND s3_key IS NULL RETURNING id`,[id,size,mime,key])).rowCount === 1;
}
export async function failUpload(id: number) {
  await query("UPDATE nodes SET status='error' WHERE id=$1 AND status='pending'",[id]);
}
export async function trashNodes(id: number) {
  return (await query<{s3_key: string | null}>(`WITH RECURSIVE subtree AS (
    SELECT id FROM nodes WHERE id=$1 UNION ALL
    SELECT n.id FROM nodes n JOIN subtree t ON n.parent_id=t.id
  ) UPDATE nodes SET status='trashed' WHERE id IN (SELECT id FROM subtree) RETURNING s3_key`,[id])).rows;
}
export async function setShare(id: number, username: string, role: string) {
  return (await query(`INSERT INTO shares (node_id,user_id,role)
    SELECT $1,id,$3 FROM users WHERE username=$2
    ON CONFLICT (node_id,user_id) DO UPDATE SET role=EXCLUDED.role RETURNING user_id`,[id,username,role])).rowCount;
}
export async function getShares(id: number) {
  return (await query(`SELECT u.username,s.role FROM shares s JOIN users u ON u.id=s.user_id WHERE node_id=$1 ORDER BY u.username`,[id])).rows;
}
export async function getInheritedShares(id: number) {
  return (await query<{username: string; role: 'read' | 'edit'; sourceId: number; sourceName: string}>(`
    WITH RECURSIVE ancestors AS (
      SELECT id, parent_id, name, 0 AS depth FROM nodes WHERE id=$1
      UNION ALL
      SELECT p.id, p.parent_id, p.name, a.depth+1
      FROM nodes p JOIN ancestors a ON p.id=a.parent_id
    )
    SELECT DISTINCT ON (u.username)
      u.username, s.role, a.id AS "sourceId", a.name AS "sourceName"
    FROM ancestors a
    JOIN shares s ON s.node_id=a.id
    JOIN users u ON u.id=s.user_id
    WHERE a.depth > 0
    ORDER BY u.username, (s.role='edit') DESC, a.depth
  `,[id])).rows;
}
export async function removeShare(id: number, username: string) {
  await query('DELETE FROM shares WHERE node_id=$1 AND user_id=(SELECT id FROM users WHERE username=$2)',[id,username]);
}
export async function processUpload(id: number, write: (node: {s3_key:string;mime:string;size:string}) => Promise<void>, finalAttempt: boolean) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // El bloqueo serializa procesamiento y cancelación de la misma carga.
    const {rows:[node]} = await client.query('SELECT * FROM nodes WHERE id=$1 FOR UPDATE',[id]);
    if (node?.status === 'pending') {
      try {
        await write(node);
        await client.query("UPDATE nodes SET status='ready' WHERE id=$1",[id]);
      } catch (error) {
        if (!finalAttempt) throw error;
        console.error('Carga fallida tras tres intentos:',id,error);
        await client.query("UPDATE nodes SET status='error' WHERE id=$1",[id]);
      }
    }
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
