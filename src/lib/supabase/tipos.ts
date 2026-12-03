/**
 * Tipos de la base de datos con nombres en español.
 *
 * `tipos-bd.ts` lo genera Supabase (npm run supabase:tipos) y usa los nombres
 * en inglés de la herramienta; no se edita a mano. Aquí se exponen alias
 * cómodos para usar en la app.
 */
import type { Database } from "./tipos-bd";

export type BaseDeDatos = Database;

type TablasPublicas = Database["public"]["Tables"];
type VistasPublicas = Database["public"]["Views"];

/** Una fila tal como se lee de una tabla. Ej.: Fila<"pagos">. */
export type Fila<T extends keyof TablasPublicas> = TablasPublicas[T]["Row"];

/** Los datos para insertar en una tabla. Ej.: NuevaFila<"pagos">. */
export type NuevaFila<T extends keyof TablasPublicas> = TablasPublicas[T]["Insert"];

/** Una fila de una vista. Ej.: FilaVista<"estado_cuenta_casas">. */
export type FilaVista<T extends keyof VistasPublicas> = VistasPublicas[T]["Row"];

/** Valores posibles de un tipo enumerado. Ej.: Enumerado<"estado_pago">. */
export type Enumerado<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
