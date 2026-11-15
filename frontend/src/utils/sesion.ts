const CLAVE_TOKEN = 'newdrive.token';

export interface UsuarioSesion {
  id: number;
  username: string;
}

export interface SesionActual {
  token: string;
  usuario: UsuarioSesion;
}

function obtenerUsuarioDelToken(token: string): UsuarioSesion | null {
  const carga = token.split('.')[1];
  if (!carga) return null;

  try {
    const base64 = carga.replace(/-/g, '+').replace(/_/g, '/');
    const base64ConRelleno = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(base64ConRelleno), (caracter) => caracter.charCodeAt(0));
    const afirmaciones: unknown = JSON.parse(new TextDecoder().decode(bytes));

    if (typeof afirmaciones !== 'object' || afirmaciones === null) return null;
    const datos = afirmaciones as Record<string, unknown>;
    if (
      typeof datos.userId !== 'number'
      || typeof datos.username !== 'string'
      || typeof datos.exp !== 'number'
      || datos.exp * 1000 <= Date.now()
    ) {
      return null;
    }

    return { id: datos.userId, username: datos.username };
  } catch {
    return null;
  }
}

export function obtenerSesionGuardada(): SesionActual | null {
  const token = localStorage.getItem(CLAVE_TOKEN);
  if (!token) return null;

  const usuario = obtenerUsuarioDelToken(token);
  if (!usuario) {
    localStorage.removeItem(CLAVE_TOKEN);
    return null;
  }

  return { token, usuario };
}

export function obtenerTokenGuardado(): string | null {
  return localStorage.getItem(CLAVE_TOKEN);
}

export function guardarToken(token: string): SesionActual {
  const usuario = obtenerUsuarioDelToken(token);
  if (!usuario) throw new Error('El servidor devolvió un token inválido o expirado.');

  localStorage.setItem(CLAVE_TOKEN, token);
  return { token, usuario };
}

export function borrarTokenGuardado(): void {
  localStorage.removeItem(CLAVE_TOKEN);
}
