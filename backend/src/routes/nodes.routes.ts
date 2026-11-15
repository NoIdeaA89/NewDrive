import { Router } from 'express';
import { crear } from '../controllers/nodes.controller.js';
import { autenticarUsuario } from '../middlewares/autenticacion.middleware.js';

const enrutador = Router();

enrutador.post('/', autenticarUsuario, crear);

export default enrutador;
