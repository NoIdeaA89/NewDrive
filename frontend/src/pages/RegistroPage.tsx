import axios from "axios";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../services/api";
import { AuthLayout } from "../components/AuthLayout";
import { Icon } from "../components/Icon";

function obtenerMensajeError(error: unknown): string {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    if (error.response?.status === 409) return "El nombre de usuario ya existe";
    return (
      error.response?.data?.error ?? "No se pudo conectar con el servidor."
    );
  }
  return "Ocurrió un error al crear la cuenta.";
}

export function RegistroPage() {
  const navegar = useNavigate();
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [mensajeError, setMensajeError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function enviarFormulario(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensajeError("");

    if (!nombreUsuario.trim() || !contrasena) {
      setMensajeError("Completa todos los campos.");
      return;
    }

    if (new TextEncoder().encode(contrasena).length > 72) {
      setMensajeError("La contraseña no puede superar los 72 bytes.");
      return;
    }

    setCargando(true);
    try {
      await api.post("/auth/register", {
        username: nombreUsuario.trim(),
        password: contrasena,
      });
      navegar("/login", {
        replace: true,
        state: { aviso: "Registro exitoso. Ya puedes iniciar sesión." },
      });
    } catch (error) {
      setMensajeError(obtenerMensajeError(error));
    } finally {
      setCargando(false);
    }
  }

  return (
    <AuthLayout>
      <h1>Crear cuenta</h1>
      <p className="descripcion-acceso">
        Regístrate para acceder a tu espacio.
      </p>

      <form
        className="formulario-acceso"
        onSubmit={enviarFormulario}
        noValidate
      >
        <label htmlFor="nombreUsuario">Nombre de usuario</label>
        <input
          autoComplete="username"
          id="nombreUsuario"
          placeholder="Elige un nombre de usuario"
          onChange={(evento) => setNombreUsuario(evento.target.value)}
          value={nombreUsuario}
        />

        <label htmlFor="contrasena">Contraseña</label>
        <input
          autoComplete="new-password"
          id="contrasena"
          onChange={(evento) => setContrasena(evento.target.value)}
          type="password"
          placeholder="Crea tu contraseña"
          value={contrasena}
        />

        {mensajeError && (
          <p className="mensaje-error" role="alert">
            {mensajeError}
          </p>
        )}

        <button className="boton-principal" disabled={cargando} type="submit">
          {cargando ? "Creando cuenta…" : "Registrarme"} <Icon name="arrow" />
        </button>
      </form>

      <p className="enlace-acceso">
        ¿Ya tienes una cuenta? <Link to="/login">Iniciar sesión</Link>
      </p>
    </AuthLayout>
  );
}
