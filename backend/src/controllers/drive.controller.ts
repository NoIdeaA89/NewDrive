import type { RequestHandler } from 'express';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import * as drive from '../services/drive.service.js';

const handle = (fn: RequestHandler): RequestHandler => (req,res,next) => {
  Promise.resolve(fn(req,res,next)).catch(next);
};
const parent = (value: unknown) => value === undefined || value === null || value === '' ? null : drive.validId(value);
export const list = handle(async (req,res) => { res.json({nodes:await drive.list(res.locals.userId,parent(req.query.parentId),req.query.shared === 'true')}); });
export const create = handle(async (req,res) => {
  if (!['file','folder'].includes(req.body.type)) throw new drive.DriveError(400,'Tipo inválido.');
  res.status(201).json({node:await drive.create(res.locals.userId,parent(req.body.parentId),req.body.name,req.body.type)});
});
export const get = handle(async (req,res) => { res.json({node:await drive.authorized(drive.validId(req.params.id),res.locals.userId)}); });
export const upload = handle(async (req,res) => {
  if (!req.file) throw new drive.DriveError(400,'Selecciona un archivo.');
  res.status(202).json({node:await drive.upload(drive.validId(req.params.id),res.locals.userId,req.file)});
});
export const remove = handle(async (req,res) => { await drive.remove(drive.validId(req.params.id),res.locals.userId); res.sendStatus(204); });
export const rename = handle(async (req,res) => { res.json({node:await drive.rename(drive.validId(req.params.id),res.locals.userId,req.body.name)}); });
export const move = handle(async (req,res) => {
  res.json({node:await drive.move(drive.validId(req.params.id),res.locals.userId,drive.validId(req.body.parentId))});
});
export const download = handle(async (req,res) => {
  const {node,object} = await drive.download(drive.validId(req.params.id),res.locals.userId);
  res.attachment(node.name); res.type(node.mime || 'application/octet-stream');
  if (object.ContentLength !== undefined) res.setHeader('Content-Length',object.ContentLength);
  await pipeline(object.Body as Readable,res);
});
export const shares = handle(async (req,res) => { res.json({shares:await drive.shares(drive.validId(req.params.id),res.locals.userId)}); });
export const share = handle(async (req,res) => { await drive.share(drive.validId(req.params.id),res.locals.userId,req.body.username,req.body.role); res.sendStatus(204); });
export const unshare = handle(async (req,res) => { await drive.unshare(drive.validId(req.params.id),res.locals.userId,String(req.params.username)); res.sendStatus(204); });
