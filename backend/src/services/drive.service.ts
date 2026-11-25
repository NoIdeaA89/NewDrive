import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { SendMessageCommand } from '@aws-sdk/client-sqs';
import { s3, sqs, BUCKET, QUEUE_URL } from '../config/aws.js';
import * as repo from '../repositories/drive.repository.js';

export class DriveError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function validId(value: unknown): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new DriveError(400,'Identificador inválido.');
  return id;
}
export function validName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 255 || /[\\/\x00-\x1f]/.test(value)
    || ['.','..'].includes(value.trim())) throw new DriveError(400,'Nombre inválido.');
  return value.trim();
}
export async function authorized(id: number, user: number, edit = false, owner = false) {
  const node = await repo.getNode(id,user);
  if (!node) throw new DriveError(404,'Archivo o carpeta no encontrado.');
  if ((edit && node.role === 'read') || (owner && node.role !== 'owner')) throw new DriveError(403,'No tienes permiso para esta acción.');
  return node;
}
export async function list(user: number, parent: number | null, shared: boolean) {
  if (parent !== null) {
    const node = await authorized(parent,user);
    if (node.type !== 'folder') throw new DriveError(400,'El destino no es una carpeta.');
  }
  return repo.listNodes(user,parent,shared);
}
export async function create(user: number, parent: number | null, name: string, type: 'file' | 'folder') {
  let owner = user;
  if (parent !== null) {
    const folder = await authorized(parent,user,true);
    if (folder.type !== 'folder') throw new DriveError(400,'El destino no es una carpeta.');
    owner = folder.ownerId;
  }
  const id = await repo.insertNode(owner,parent,validName(name),type);
  return authorized(id,user);
}
export async function upload(id: number, user: number, file: Express.Multer.File) {
  try {
    const node = await authorized(id,user,true);
    if (node.type !== 'file' || node.status !== 'pending') throw new DriveError(409,'La carga ya terminó o fue cancelada.');
    const key = `${node.ownerId}/${id}/${randomUUID()}`;
    if (!await repo.stageUpload(id,file.size,file.mimetype,key)) throw new DriveError(409,'La carga ya fue recibida o cancelada.');
    try {
      await sqs.send(new SendMessageCommand({QueueUrl:QUEUE_URL,MessageBody:JSON.stringify({id,path:file.path})}));
    } catch (error) { await repo.failUpload(id); throw error; }
    return authorized(id,user);
  } catch (error) { await unlink(file.path).catch(() => {}); throw error; }
}
export async function remove(id: number, user: number) {
  await authorized(id,user,true);
  const nodes = await repo.trashNodes(id);
  for (const node of nodes) if (node.s3_key) await s3.send(new DeleteObjectCommand({Bucket:BUCKET,Key:node.s3_key}));
}
export async function rename(id: number,user: number,name: unknown) {
  await authorized(id,user,true); await repo.renameNode(id,validName(name));
  return authorized(id,user);
}
export async function move(id: number,user: number,parentId: number) {
  const node = await authorized(id,user,true);
  if (node.type !== 'file') throw new DriveError(400,'Solo se pueden mover archivos.');
  if (node.status !== 'ready') throw new DriveError(409,'Solo se pueden mover archivos listos.');

  const folder = await authorized(parentId,user,true);
  if (folder.type !== 'folder') throw new DriveError(400,'El destino no es una carpeta.');
  if (folder.ownerId !== node.ownerId) throw new DriveError(409,'No se puede mover un archivo a una carpeta de otro propietario.');
  if (node.parentId === folder.id) return node;
  if (!await repo.moveNode(id,folder.id)) throw new DriveError(404,'Archivo no encontrado.');
  return authorized(id,user);
}
export async function download(id: number,user: number) {
  const node = await authorized(id,user);
  if (node.type !== 'file' || node.status !== 'ready' || !node.s3Key) throw new DriveError(409,'El archivo aún no está disponible.');
  return {node, object:await s3.send(new GetObjectCommand({Bucket:BUCKET,Key:node.s3Key}))};
}
export async function shares(id: number,user: number) {
  await authorized(id,user,false,true);
  const [shares, inheritedShares] = await Promise.all([repo.getShares(id), repo.getInheritedShares(id)]);
  return {shares, inheritedShares};
}
export async function share(id: number,user: number,username: unknown,role: unknown) {
  await authorized(id,user,false,true);
  if (typeof username !== 'string' || !username.trim() || !['read','edit'].includes(String(role))) throw new DriveError(400,'Indica usuario y permiso read o edit.');
  if (!await repo.setShare(id,username.trim(),String(role))) throw new DriveError(404,'Usuario no encontrado.');
}
export async function unshare(id: number,user: number,username: string) {
  await authorized(id,user,false,true); await repo.removeShare(id,username);
}
