import { Router } from 'express';
import multer from 'multer';
import { mkdirSync } from 'node:fs';
import { env } from '../config/env.js';
import * as c from '../controllers/drive.controller.js';
import { authorized, validId } from '../services/drive.service.js';

mkdirSync(env.uploadDir,{recursive:true});
const upload = multer({dest:env.uploadDir,limits:{fileSize:env.maxFileSize,files:1}});
const router = Router();
router.get('/',c.list);
router.post('/',c.create);
router.get('/:id',c.get);
router.patch('/:id',c.rename);
router.patch('/:id/move',c.move);
router.delete('/:id',c.remove);
router.put('/:id/content',(req,res,next) => {
  try { authorized(validId(req.params.id),res.locals.userId,true).then(() => next(),next); }
  catch (error) { next(error); }
},upload.single('file'),c.upload);
router.get('/:id/download',c.download);
router.get('/:id/shares',c.shares);
router.put('/:id/shares',c.share);
router.delete('/:id/shares/:username',c.unshare);
export default router;
