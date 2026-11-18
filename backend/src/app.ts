import express from 'express';
import cors from 'cors';
import rutasAutenticacion from './routes/auth.routes.js';
import rutasNodos from './routes/nodes.routes.js';
import rutasDrive from './routes/drive.routes.js';
import { autenticarUsuario } from './middlewares/autenticacion.middleware.js';
import { manejarErrores } from './middlewares/manejoErrores.middleware.js';

const app = express();
const analizarJson = express.json();

app.use(cors());
app.use('/api/auth', analizarJson, rutasAutenticacion);
app.use('/api/auth', (_solicitud, respuesta) => {
  respuesta.status(404).json({ error: 'Ruta de autenticación no encontrada.' });
});
app.get('/api/health', (_solicitud, respuesta) => {
  respuesta.status(200).json({ status: 'ok' });
});

app.use('/api', autenticarUsuario);
app.use(analizarJson);
app.use('/api/nodes', rutasNodos);
app.use('/api/drive', rutasDrive);
app.use(manejarErrores);

export default app;
