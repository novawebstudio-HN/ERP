"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Cargando, PantallaAcceso } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { destinoTrasEntrar, vieneDeCorreoDeContrasena } from "@/lib/acceso/destino";
import { mensajeDeError } from "@/lib/acceso/mensajes";
import { useSesion } from "@/lib/acceso/sesion";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

/**
 * Página principal: inicio de sesión. Si ya hay una sesión abierta, manda a la
 * persona a su vista según su rol.
 */
export default function Entrada() {
  // Se lee ANTES de que supabase-js tome la sesión del enlace y limpie la dirección.
  const [desdeCorreo] = useState(
    () => typeof window !== "undefined" && vieneDeCorreoDeContrasena(window.location.hash),
  );
  const sesion = useSesion();
  const router = useRouter();

  useEffect(() => {
    if (sesion.estado !== "listo") return;
    router.replace(desdeCorreo ? "/nueva-contrasena/" : destinoTrasEntrar(sesion.acceso));
  }, [sesion, router, desdeCorreo]);

  return (
    <PantallaAcceso titulo="Entrar" descripcion="Usa el correo y la contraseña de tu cuenta.">
      {sesion.estado === "sin-configurar" && (
        <Aviso tipo="info" titulo="El inicio de sesión todavía no está disponible">
          La conexión con el servidor de la colonia no está configurada. Avisa a la administración.
        </Aviso>
      )}
      {sesion.estado === "error" && (
        <Aviso tipo="peligro" anunciar>
          {sesion.mensaje}
        </Aviso>
      )}
      {sesion.estado === "sin-sesion" && <FormularioEntrar />}
      {(sesion.estado === "cargando" || sesion.estado === "listo") && <Cargando />}
    </PantallaAcceso>
  );
}

function FormularioEntrar() {
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviando(true);
    setError(null);
    const { error: errorAuth } = await obtenerClienteSupabase().auth.signInWithPassword({
      email: correo.trim(),
      password: contrasena,
    });
    // Si todo salió bien, useSesion recibe el aviso y la página redirige sola.
    if (errorAuth) {
      setError(mensajeDeError(errorAuth));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="flex flex-col gap-4" noValidate>
      <Campo
        etiqueta="Correo"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        value={correo}
        onChange={(e) => setCorreo(e.target.value)}
      />
      <Campo
        etiqueta="Contraseña"
        type="password"
        autoComplete="current-password"
        required
        value={contrasena}
        onChange={(e) => setContrasena(e.target.value)}
      />
      {error && (
        <Aviso tipo="peligro" anunciar>
          {error}
        </Aviso>
      )}
      <Boton
        type="submit"
        tamano="grande"
        anchoCompleto
        disabled={enviando || !correo || !contrasena}
      >
        {enviando ? "Entrando…" : "Entrar"}
      </Boton>
      <Link
        href="/recuperar/"
        className="min-h-11 self-start py-2 font-semibold text-primario underline"
      >
        ¿Olvidaste tu contraseña?
      </Link>
    </form>
  );
}
