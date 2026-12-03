"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Cargando, PantallaAcceso } from "@/componentes/acceso/PantallaAcceso";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { destinoTrasEntrar, mfaPendiente, RUTAS } from "@/lib/acceso/destino";
import { MENSAJE_GENERAL, mensajeDeError } from "@/lib/acceso/mensajes";
import { cargarAcceso, cerrarSesion, useSesion } from "@/lib/acceso/sesion";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

/**
 * Verificación en dos pasos (TOTP), obligatoria para la administración y la
 * Junta. La primera vez se registra la app autenticadora con un QR; después
 * solo se pide el código de 6 dígitos.
 */
export default function Verificacion() {
  const sesion = useSesion();
  const router = useRouter();

  const pendiente = sesion.estado === "listo" && mfaPendiente(sesion.acceso);

  useEffect(() => {
    if (sesion.estado === "sin-sesion" || sesion.estado === "sin-configurar") {
      router.replace(RUTAS.entrada);
    } else if (sesion.estado === "listo" && !pendiente) {
      router.replace(destinoTrasEntrar(sesion.acceso));
    }
  }, [sesion, pendiente, router]);

  return (
    <PantallaAcceso
      titulo="Verificación en dos pasos"
      descripcion="Por seguridad, la administración y la Junta confirman su identidad con un código de su celular."
    >
      {pendiente ? (
        <FlujoVerificacion
          alTerminar={async () => {
            const acceso = await cargarAcceso();
            router.replace(acceso ? destinoTrasEntrar(acceso) : RUTAS.entrada);
          }}
        />
      ) : sesion.estado === "error" ? (
        <Aviso tipo="peligro" anunciar>
          {sesion.mensaje}
        </Aviso>
      ) : (
        <Cargando />
      )}
      <Boton
        variante="fantasma"
        className="self-start"
        onClick={async () => {
          await cerrarSesion();
          router.replace(RUTAS.entrada);
        }}
      >
        Salir
      </Boton>
    </PantallaAcceso>
  );
}

type Fase =
  | { fase: "preparando" }
  | { fase: "registrar"; factorId: string; qr: string; secreto: string }
  | { fase: "verificar"; factorId: string }
  | { fase: "error"; mensaje: string };

function FlujoVerificacion({ alTerminar }: { alTerminar: () => Promise<void> }) {
  const [estado, setEstado] = useState<Fase>({ fase: "preparando" });
  const [codigo, setCodigo] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preparado = useRef(false);

  useEffect(() => {
    if (preparado.current) return;
    preparado.current = true;
    void (async () => {
      const mfa = obtenerClienteSupabase().auth.mfa;
      const { data: factores, error: errorLista } = await mfa.listFactors();
      if (errorLista) return setEstado({ fase: "error", mensaje: MENSAJE_GENERAL });

      const verificado = factores.totp.find((factor) => factor.status === "verified");
      if (verificado) return setEstado({ fase: "verificar", factorId: verificado.id });

      // Registros a medias de intentos anteriores: se quitan para empezar limpio.
      for (const factor of factores.all) {
        if (factor.factor_type === "totp" && factor.status === "unverified") {
          await mfa.unenroll({ factorId: factor.id });
        }
      }
      const { data: nuevo, error: errorRegistro } = await mfa.enroll({
        factorType: "totp",
        friendlyName: "App autenticadora",
        issuer: "Las Colinas",
      });
      if (errorRegistro)
        return setEstado({ fase: "error", mensaje: mensajeDeError(errorRegistro) });
      setEstado({
        fase: "registrar",
        factorId: nuevo.id,
        qr: nuevo.totp.qr_code,
        secreto: nuevo.totp.secret,
      });
    })();
  }, []);

  async function verificar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (estado.fase !== "registrar" && estado.fase !== "verificar") return;
    setVerificando(true);
    setError(null);
    const { error: errorVerificacion } = await obtenerClienteSupabase().auth.mfa.challengeAndVerify(
      {
        factorId: estado.factorId,
        code: codigo.trim(),
      },
    );
    if (errorVerificacion) {
      setError(mensajeDeError(errorVerificacion));
      setVerificando(false);
      return;
    }
    await alTerminar();
  }

  if (estado.fase === "preparando") return <Cargando />;
  if (estado.fase === "error") {
    return (
      <Aviso tipo="peligro" anunciar>
        {estado.mensaje}
      </Aviso>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {estado.fase === "registrar" && (
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-lg">
          <li>
            Instala en tu celular una app autenticadora, por ejemplo Google Authenticator o
            Microsoft Authenticator.
          </li>
          <li>
            En la app, agrega una cuenta escaneando este código:
            {/* El QR viene como imagen SVG generada por Supabase; no necesita optimizarse. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={estado.qr}
              alt="Código QR para agregar Las Colinas a tu app autenticadora"
              className="mt-3 size-48 rounded-lg border border-borde bg-white p-2"
            />
          </li>
          <li>
            Si no puedes escanear, escribe esta clave en la app:
            <code
              aria-label="Clave para escribir a mano"
              data-clave-totp={estado.secreto}
              className="mt-2 block rounded-lg bg-primario-suave px-3 py-2 font-mono text-base break-all"
            >
              {estado.secreto.replace(/(.{4})/g, "$1 ").trim()}
            </code>
          </li>
          <li>Escribe abajo el código de 6 dígitos que muestra la app.</li>
        </ol>
      )}

      <form onSubmit={verificar} className="flex flex-col gap-4" noValidate>
        <Campo
          etiqueta="Código de 6 dígitos"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          required
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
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
          disabled={verificando || codigo.length !== 6}
        >
          {verificando ? "Verificando…" : "Verificar"}
        </Boton>
      </form>
    </div>
  );
}
