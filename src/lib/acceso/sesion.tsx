"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { obtenerClienteSupabase, supabaseConfigurado } from "@/lib/supabase/cliente";
import { normalizarRoles, type NivelSesion, type Rol } from "./destino";

/** Quién está usando la app y qué puede hacer. */
export interface Acceso {
  usuarioId: string;
  correo: string;
  nombre: string;
  roles: Rol[];
  nivelActual: NivelSesion | null;
}

export type EstadoSesion =
  | { estado: "cargando" }
  | { estado: "sin-configurar" }
  | { estado: "sin-sesion" }
  | { estado: "error"; mensaje: string }
  | { estado: "listo"; acceso: Acceso };

// La garita debe abrir sin internet (CLAUDE.md, principio 5). Si no hay
// conexión, se usa el último acceso del guardia guardado en el celular. Solo
// para el rol guardia: las demás vistas necesitan internet de todos modos.
// Es comodidad de la interfaz: lo que el guardia registre se envía al volver la
// conexión, con su sesión real, y la base de datos lo revisa igual.
const CLAVE_ACCESO_GUARDADO = "las-colinas:acceso-garita";

/** ¿El error es por falta de conexión (y no por permisos o datos)? */
export function esErrorDeConexion(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const { name, message } = (error ?? {}) as { name?: string; message?: string };
  return (
    name === "AuthRetryableFetchError" ||
    /failed to fetch|fetch failed|networkerror|load failed|network request failed/i.test(
      message ?? "",
    )
  );
}

function guardarAccesoGarita(acceso: Acceso): void {
  try {
    if (acceso.roles.includes("guardia")) {
      localStorage.setItem(
        CLAVE_ACCESO_GUARDADO,
        JSON.stringify({ ...acceso, roles: ["guardia"], nivelActual: null }),
      );
    } else {
      localStorage.removeItem(CLAVE_ACCESO_GUARDADO);
    }
  } catch {
    // Sin almacenamiento (modo privado): la garita necesitará conexión para abrir.
  }
}

function accesoGarita(): Acceso | null {
  try {
    const guardado = JSON.parse(
      localStorage.getItem(CLAVE_ACCESO_GUARDADO) ?? "null",
    ) as Acceso | null;
    return guardado?.roles?.includes("guardia") ? { ...guardado, roles: ["guardia"] } : null;
  } catch {
    return null;
  }
}

/** Lee la sesión guardada en el dispositivo, los roles activos y el nivel de MFA. */
export async function cargarAcceso(): Promise<Acceso | null> {
  const cliente = obtenerClienteSupabase();
  const {
    data: { session },
    error,
  } = await cliente.auth.getSession();
  if (!session) return error && esErrorDeConexion(error) ? accesoGarita() : null;

  const usuarioId = session.user.id;
  // Sin conexión no se espera a que fallen las consultas (supabase-js las
  // reintenta varias veces): la garita abre de una vez con lo guardado.
  if (!navigator.onLine) {
    const guardado = accesoGarita();
    if (guardado?.usuarioId === usuarioId) return guardado;
  }
  const [roles, perfil, nivel] = await Promise.all([
    cliente.from("roles_usuario").select("rol").eq("perfil_id", usuarioId).eq("activo", true),
    cliente.from("perfiles").select("nombre_completo").eq("id", usuarioId).maybeSingle(),
    cliente.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (roles.error) {
    const guardado = esErrorDeConexion(roles.error) ? accesoGarita() : null;
    if (guardado?.usuarioId === usuarioId) return guardado;
    throw roles.error;
  }

  const acceso: Acceso = {
    usuarioId,
    correo: session.user.email ?? "",
    nombre: perfil.data?.nombre_completo || session.user.email || "",
    roles: normalizarRoles(roles.data.map((fila) => fila.rol)),
    nivelActual: (nivel.data?.currentLevel as NivelSesion | null | undefined) ?? null,
  };
  guardarAccesoGarita(acceso);
  return acceso;
}

/** Estado de la sesión, actualizado cuando alguien entra, sale o pasa el MFA. */
export function useSesion(): EstadoSesion & { recargar: () => Promise<void> } {
  const [estado, setEstado] = useState<EstadoSesion>(() =>
    supabaseConfigurado() ? { estado: "cargando" } : { estado: "sin-configurar" },
  );

  const recargar = useCallback(async () => {
    if (!supabaseConfigurado()) return;
    try {
      const acceso = await cargarAcceso();
      setEstado(acceso ? { estado: "listo", acceso } : { estado: "sin-sesion" });
    } catch (error) {
      const guardado = esErrorDeConexion(error) ? accesoGarita() : null;
      if (guardado) {
        setEstado({ estado: "listo", acceso: guardado });
        return;
      }
      setEstado({
        estado: "error",
        mensaje: "No se pudo cargar tu cuenta. Revisa tu conexión e intenta de nuevo.",
      });
    }
  }, []);

  useEffect(() => {
    if (!supabaseConfigurado()) return;
    const cliente = obtenerClienteSupabase();
    // La primera carga llega con el evento INITIAL_SESSION.
    const { data } = cliente.auth.onAuthStateChange((evento) => {
      if (evento === "TOKEN_REFRESHED") return;
      // Fuera del callback: supabase-js recomienda no esperar otras llamadas dentro.
      setTimeout(() => void recargar(), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [recargar]);

  return { ...estado, recargar };
}

const ContextoAcceso = createContext<Acceso | null>(null);

export function ProveedorAcceso({ acceso, children }: { acceso: Acceso; children: ReactNode }) {
  return <ContextoAcceso.Provider value={acceso}>{children}</ContextoAcceso.Provider>;
}

/** Datos de quien está usando la app, dentro de una RutaProtegida. */
export function useAcceso(): Acceso {
  const acceso = useContext(ContextoAcceso);
  if (!acceso) throw new Error("useAcceso solo se puede usar dentro de <RutaProtegida>.");
  return acceso;
}

export async function cerrarSesion(): Promise<void> {
  try {
    localStorage.removeItem(CLAVE_ACCESO_GUARDADO);
  } catch {
    // Nada que borrar.
  }
  await obtenerClienteSupabase().auth.signOut();
}

/** Dirección completa de una pantalla de la app (para los enlaces de los correos). */
export function urlCompleta(ruta: string): string {
  const base = process.env.NEXT_PUBLIC_RUTA_BASE ?? "";
  return `${window.location.origin}${base}${ruta}`;
}
