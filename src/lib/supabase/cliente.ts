import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { BaseDeDatos } from "./tipos";

/**
 * Cliente de Supabase para el navegador.
 *
 * Usa solo la clave pública (publishable/anon). Esa clave está pensada para ir
 * en el navegador: lo que cada usuario puede leer o escribir lo deciden las
 * políticas RLS de la base de datos, no esta clave.
 *
 * La clave de servicio (service_role) y la clave privada de firma de los QR
 * NUNCA van aquí: solo viven en las Edge Functions de Supabase.
 */
let cliente: SupabaseClient<BaseDeDatos> | null = null;

/**
 * true si la app tiene a qué Supabase conectarse. En GitHub Pages, mientras no
 * exista el proyecto en la nube, es false y solo se ve la demostración.
 */
export function supabaseConfigurado(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_CLAVE_PUBLICA,
  );
}

export function obtenerClienteSupabase(): SupabaseClient<BaseDeDatos> {
  if (cliente) return cliente;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clavePublica = process.env.NEXT_PUBLIC_SUPABASE_CLAVE_PUBLICA;

  if (!url || !clavePublica) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_CLAVE_PUBLICA. " +
        "Copia .env.example a .env.local y completa los valores (ver README).",
    );
  }

  cliente = createClient<BaseDeDatos>(url, clavePublica, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cliente;
}
