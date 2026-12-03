/**
 * Reglas de navegación según el rol y la verificación en dos pasos (MFA).
 *
 * Es solo comodidad para la interfaz: la seguridad real la ponen las políticas
 * RLS de la base de datos, que ya exigen MFA (aal2) a la administración y a la
 * Junta. Aquí se decide a qué pantalla mandar a cada persona.
 */

export type Rol = "residente" | "guardia" | "administrador" | "junta";
export type NivelSesion = "aal1" | "aal2";

export const ROLES_EN_ORDEN: Rol[] = ["residente", "guardia", "administrador", "junta"];

export const INICIO_POR_ROL: Record<Rol, string> = {
  residente: "/residente/",
  guardia: "/garita/",
  administrador: "/admin/",
  junta: "/junta/",
};

export const NOMBRE_DEL_ROL: Record<Rol, string> = {
  residente: "Residente",
  guardia: "Garita",
  administrador: "Administración",
  junta: "Junta Directiva",
};

/** Roles que exigen verificación en dos pasos (sección 4 de CLAUDE.md). */
export const ROLES_CON_MFA: readonly Rol[] = ["administrador", "junta"];

export const RUTAS = {
  entrada: "/",
  verificacion: "/verificacion/",
  elegirVista: "/elegir-vista/",
  sinAcceso: "/sin-acceso/",
} as const;

export interface EstadoAcceso {
  roles: Rol[];
  nivelActual: NivelSesion | null;
}

export function necesitaMfa(roles: readonly Rol[]): boolean {
  return roles.some((rol) => ROLES_CON_MFA.includes(rol));
}

export function mfaPendiente(estado: EstadoAcceso): boolean {
  return necesitaMfa(estado.roles) && estado.nivelActual !== "aal2";
}

/** Ordena y quita repetidos, para mostrar los roles siempre igual. */
export function normalizarRoles(roles: readonly string[]): Rol[] {
  return ROLES_EN_ORDEN.filter((rol) => roles.includes(rol));
}

/**
 * A dónde ir después de entrar. Quien tiene un rol de administración o Junta
 * pasa primero por la verificación en dos pasos, aunque también sea residente.
 */
export function destinoTrasEntrar(estado: EstadoAcceso): string {
  if (estado.roles.length === 0) return RUTAS.sinAcceso;
  if (mfaPendiente(estado)) return RUTAS.verificacion;
  const [unico] = estado.roles;
  if (estado.roles.length === 1 && unico) return INICIO_POR_ROL[unico];
  return RUTAS.elegirVista;
}

export type Permiso = "permitido" | "sin-rol" | "falta-mfa";

/** Si la persona puede abrir la vista de un rol. */
export function permisoParaVista(estado: EstadoAcceso, rol: Rol): Permiso {
  if (!estado.roles.includes(rol)) return "sin-rol";
  if (mfaPendiente(estado)) return "falta-mfa";
  return "permitido";
}

/**
 * ¿La dirección viene de un correo de invitación o de recuperación?
 * Las invitaciones que se mandan desde el panel de Supabase llevan a la página
 * principal (Site URL) y no a /nueva-contrasena/; con esto la app reconoce el
 * enlace (#…&type=invite) y manda a la persona a crear su contraseña.
 */
export function vieneDeCorreoDeContrasena(hash: string): boolean {
  const parametros = new URLSearchParams(hash.replace(/^#/, ""));
  const tipo = parametros.get("type");
  return parametros.has("access_token") && (tipo === "invite" || tipo === "recovery");
}
