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

/** Lee la sesión guardada en el dispositivo, los roles activos y el nivel de MFA. */
export async function cargarAcceso(): Promise<Acceso | null> {
  const cliente = obtenerClienteSupabase();
  const {
    data: { session },
  } = await cliente.auth.getSession();
  if (!session) return null;

  const usuarioId = session.user.id;
  const [roles, perfil, nivel] = await Promise.all([
    cliente.from("roles_usuario").select("rol").eq("perfil_id", usuarioId).eq("activo", true),
    cliente.from("perfiles").select("nombre_completo").eq("id", usuarioId).maybeSingle(),
    cliente.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (roles.error) throw roles.error;

  return {
    usuarioId,
    correo: session.user.email ?? "",
    nombre: perfil.data?.nombre_completo || session.user.email || "",
    roles: normalizarRoles(roles.data.map((fila) => fila.rol)),
    nivelActual: (nivel.data?.currentLevel as NivelSesion | null | undefined) ?? null,
  };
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
    } catch {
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
  await obtenerClienteSupabase().auth.signOut();
}

/** Dirección completa de una pantalla de la app (para los enlaces de los correos). */
export function urlCompleta(ruta: string): string {
  const base = process.env.NEXT_PUBLIC_RUTA_BASE ?? "";
  return `${window.location.origin}${base}${ruta}`;
}
