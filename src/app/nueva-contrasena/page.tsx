"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Cargando, PantallaAcceso } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { destinoTrasEntrar } from "@/lib/acceso/destino";
import { mensajeDeError, revisarContrasena } from "@/lib/acceso/mensajes";
import { cargarAcceso, useSesion } from "@/lib/acceso/sesion";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

/**
 * Aquí llegan los enlaces de los correos de invitación y de recuperación. El
 * enlace trae una sesión temporal (supabase-js la lee de la dirección) con la
 * que la persona crea su contraseña.
 */
export default function NuevaContrasena() {
  const sesion = useSesion();
  const [esperando, setEsperando] = useState(true);
  const [errorEnEnlace, setErrorEnEnlace] = useState(false);

  // Da tiempo a que supabase-js lea la sesión que viene en el enlace. Si el
  // enlace venció, Supabase lo indica en la dirección (#error_description=…).
  useEffect(() => {
    const vencido = window.location.hash.includes("error_description");
    const temporizador = setTimeout(
      () => {
        setErrorEnEnlace(vencido);
        setEsperando(false);
      },
      vencido ? 0 : 4000,
    );
    return () => clearTimeout(temporizador);
  }, []);

  return (
    <PantallaAcceso
      titulo="Crea tu contraseña"
      descripcion="Con ella vas a entrar a la app de la colonia."
    >
      {sesion.estado === "listo" ? (
        <FormularioContrasena />
      ) : sesion.estado === "sin-configurar" ? (
        <Aviso tipo="info">El inicio de sesión todavía no está disponible.</Aviso>
      ) : (sesion.estado === "cargando" || esperando) && !errorEnEnlace ? (
        <Cargando texto="Revisando el enlace…" />
      ) : (
        <>
          <Aviso tipo="alerta" titulo="El enlace no es válido o ya venció" anunciar>
            Pide uno nuevo desde “¿Olvidaste tu contraseña?” o habla con la administración.
          </Aviso>
          <Link href="/recuperar/" className="min-h-11 py-2 font-semibold text-primario underline">
            Pedir un enlace nuevo
          </Link>
        </>
      )}
    </PantallaAcceso>
  );
}

function FormularioContrasena() {
  const router = useRouter();
  const [contrasena, setContrasena] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const problema = revisarContrasena(contrasena, confirmacion);
    if (problema) {
      setError(problema);
      return;
    }
    setGuardando(true);
    setError(null);
    const { error: errorAuth } = await obtenerClienteSupabase().auth.updateUser({
      password: contrasena,
    });
    if (errorAuth) {
      setError(mensajeDeError(errorAuth));
      setGuardando(false);
      return;
    }
    const acceso = await cargarAcceso();
    router.replace(acceso ? destinoTrasEntrar(acceso) : "/");
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4" noValidate>
      <Campo
        etiqueta="Contraseña nueva"
        type="password"
        autoComplete="new-password"
        ayuda="Al menos 10 caracteres, con letras y números."
        required
        value={contrasena}
        onChange={(e) => setContrasena(e.target.value)}
      />
      <Campo
        etiqueta="Repite la contraseña"
        type="password"
        autoComplete="new-password"
        required
        value={confirmacion}
        onChange={(e) => setConfirmacion(e.target.value)}
      />
      {error && (
        <Aviso tipo="peligro" anunciar>
          {error}
        </Aviso>
      )}
      <Boton type="submit" tamano="grande" anchoCompleto disabled={guardando}>
        {guardando ? "Guardando…" : "Guardar contraseña"}
      </Boton>
    </form>
  );
}
