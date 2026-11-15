import bcrypt from 'bcryptjs';
import { insertarCarpetaSemilla, insertarUsuarioSemilla } from './repositories/seed.repository.js';

const RONDAS_SALT = 12;

const CUENTAS_PRUEBA = [
  {
    nombreUsuario: 'demo-ana',
    contrasena: 'DemoAna123!',
    carpetas: ['Documentos', 'Fotos'],
  },
  {
    nombreUsuario: 'demo-luis',
    contrasena: 'DemoLuis123!',
    carpetas: ['Trabajo', 'Compartido'],
  },
];

export async function seed(): Promise<void> {
  for (const cuenta of CUENTAS_PRUEBA) {
    const hashContrasena = await bcrypt.hash(cuenta.contrasena, RONDAS_SALT);
    const idUsuario = await insertarUsuarioSemilla(cuenta.nombreUsuario, hashContrasena);

    for (const nombreCarpeta of cuenta.carpetas) {
      await insertarCarpetaSemilla(idUsuario, nombreCarpeta);
    }
  }
}
