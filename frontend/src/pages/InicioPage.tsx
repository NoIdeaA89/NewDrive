import { Link } from 'react-router-dom';
import { useSesion } from '../context/useSesion';

export function InicioPage() {
  const { sesion, cerrarSesion } = useSesion();

  return (
    <div className="pagina-inicio">
      <header className="barra-superior">
        <Link className="marca" to="/">NewDrive</Link>
        <div className="usuario-activo">
          <span>{sesion?.usuario.username}</span>
          <button className="boton-secundario" onClick={cerrarSesion} type="button">
            Cerrar sesión
          </button>
        </div>
      </header>
      <main className="contenido-inicio">
        <div className="icono-carpeta" aria-hidden="true">N</div>
        <p className="etiqueta">Tu espacio personal</p>
        <h1>Hola, {sesion?.usuario.username}</h1>
        <p>Tu sesión está activa y lista para continuar.</p>
      </main>
    </div>
  );
}
