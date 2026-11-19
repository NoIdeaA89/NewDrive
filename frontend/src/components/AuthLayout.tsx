import type { ReactNode } from "react";
import { Brand } from "./Icon";
import "./AuthLayout.css";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="pagina-acceso">
      <section className="tarjeta-acceso">
        <Brand />
        {children}
      </section>
      <p className="auth-footer">
        NewDrive <span>·</span> Organiza y comparte tus archivos
      </p>
    </main>
  );
}
