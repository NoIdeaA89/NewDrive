import { Router } from 'express';
import { crear } from '../controllers/nodes.controller.js';

const enrutador = Router();

enrutador.post('/', crear);

export default enrutador;
