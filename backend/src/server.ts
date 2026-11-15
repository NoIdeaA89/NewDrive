import app from './app.js';
import { env } from './config/env.js';
import { initDb } from './config/db.js';
import { ensureInfra } from './config/aws.js';
import { seed } from './seed.js';

await initDb();
await seed();
console.log('Datos de prueba cargados correctamente.');
await ensureInfra();

app.listen(env.port, () => console.log(`API lista en el puerto ${env.port}`));