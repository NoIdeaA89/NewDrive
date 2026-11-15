import express from 'express';
import cors from 'cors';
import rutasAutenticacion from './routes/auth.routes.js';

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api/auth', rutasAutenticacion);

export default app;