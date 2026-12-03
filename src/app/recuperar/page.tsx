"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PantallaAcceso } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { mensajeDeError } from "@/lib/acceso/mensajes";
import { urlCompleta } from "@/lib/acceso/sesion";
import { obtenerClienteSupabase, supabaseConfigurado } from "@/lib/supabase/cliente";

export default function Recuperar() {
  const [correo, setCorreo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviando(true);
    setError(null);
    const { error: errorAuth } = await obtenerClienteSupabase().auth.resetPasswordForEmail(
      correo.trim(),
      { redirectTo: urlCompleta("/nueva-contrasena/") },
    );
    setEnviando(false);
    // Por seguridad, el mensaje es el mismo exista o no la cuenta.
    if (errorAuth && errorAuth.code !== "user_not_found") setError(mensajeDeError(errorAuth));
    else setEnviado(true);
  }

  return (
    <PantallaAcceso
      titulo="Recuperar contraseña"
      descripcion="Te enviaremos un enlace a tu correo para crear una contraseña nueva."
    >
      {!supabaseConfigurado() ? (
        <Aviso tipo="info">El inicio de sesión todavía no está disponible.</Aviso>
      ) : enviado ? (
        <Aviso tipo="exito" titulo="Revisa tu correo" anunciar>
          Si el correo está registrado, te llegará un enlace en unos minutos.
        </Aviso>
      ) : (
        <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
          <Campo
            etiqueta="Correo"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
          {error && (
            <Aviso tipo="peligro" anunciar>
              {error}
            </Aviso>
          )}
          <Boton type="submit" tamano="grande" anchoCompleto disabled={enviando || !correo}>
            {enviando ? "Enviando…" : "Enviar enlace"}
          </Boton>
        </form>
      )}
      <Link href="/" className="min-h-11 self-start py-2 font-semibold text-primario underline">
        Volver a entrar
      </Link>
    </PantallaAcceso>
  );
}
