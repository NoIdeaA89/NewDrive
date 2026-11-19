import axios from "axios";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useSesion } from "../context/useSesion";
import { AuthLayout } from "../components/AuthLayout";
import { Icon } from "../components/Icon";

interface EstadoUbicacion {
  aviso?: string;
  desde?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

function obtenerMensajeError(error: unknown): string {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return (
      error.response?.data?.error ?? "No se pudo conectar con el servidor."
    );
  }
  return "Ocurrió un error al iniciar sesión.";
}

export function LoginPage() {
  const { sesion, iniciarSesion } = useSesion();
  const ubicacion = useLocation();
  const estadoUbicacion = ubicacion.state as EstadoUbicacion | null;
  const navegar = useNavigate();
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [mensajeError, setMensajeError] = useState("");
  const [cargando, setCargando] = useState(false);

  if (sesion) return <Navigate to="/" replace />;

  async function enviarFormulario(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensajeError("");
    setCargando(true);

    try {
      await iniciarSesion(nombreUsuario, contrasena);
      const destino = estadoUbicacion?.desde;
      navegar(
        destino
          ? `${destino.pathname ?? "/"}${destino.search ?? ""}${destino.hash ?? ""}`
          : "/",
        {
          replace: true,
        },
      );
    } catch (error) {
      setMensajeError(obtenerMensajeError(error));
    } finally {
      setCargando(false);
    }
  }

  return (
    <AuthLayout>
      <h1>Iniciar sesión</h1>
      <p className="descripcion-acceso">
        Ingresa tus credenciales para acceder a tu espacio.
      </p>

      {estadoUbicacion?.aviso && (
        <p className="mensaje-exito" role="status">
          {estadoUbicacion.aviso}
        </p>
      )}

      <form className="formulario-acceso" onSubmit={enviarFormulario}>
        <label htmlFor="nombreUsuario">Nombre de usuario</label>
        <input
          autoComplete="username"
          id="nombreUsuario"
          onChange={(evento) => setNombreUsuario(evento.target.value)}
          required
          placeholder="Tu nombre de usuario"
          value={nombreUsuario}
        />

        <label htmlFor="contrasena">Contraseña</label>
        <input
          autoComplete="current-password"
          id="contrasena"
          onChange={(evento) => setContrasena(evento.target.value)}
          required
          type="password"
          placeholder="Tu contraseña"
          value={contrasena}
        />

        {mensajeError && (
          <p className="mensaje-error" role="alert">
            {mensajeError}
          </p>
        )}

        <button className="boton-principal" disabled={cargando} type="submit">
          {cargando ? "Ingresando…" : "Ingresar"} <Icon name="arrow" />
        </button>
      </form>

      <p className="enlace-acceso">
        ¿Aún no tienes una cuenta? <Link to="/registro">Crear cuenta</Link>
      </p>
    </AuthLayout>
  );
}
