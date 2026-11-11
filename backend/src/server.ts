import app from './app.js';
import { env } from './config/env.js';
import { initDb } from './config/db.js';
import { ensureInfra } from './config/aws.js';

await initDb(); 
await ensureInfra();

app.listen(env.port, () => console.log(`API lista en el puerto ${env.port}`));