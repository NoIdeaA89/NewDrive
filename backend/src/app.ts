import express from 'express';
import cors from 'cors';
import rutasAutenticacion from './routes/auth.routes.js';
import rutasNodos from './routes/nodes.routes.js';

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api/auth', rutasAutenticacion);
app.use('/api/nodes', rutasNodos);

export default app;