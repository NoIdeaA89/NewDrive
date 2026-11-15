import { Router } from 'express';
import { iniciarSesion, registrar } from '../controllers/auth.controller.js';

const enrutador = Router();

enrutador.post('/register', registrar);
enrutador.post('/login', iniciarSesion);

export default enrutador;
