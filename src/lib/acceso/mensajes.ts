/**
 * Traduce los errores de Supabase Auth a mensajes claros en español.
 * Nunca muestra el texto técnico original a la persona usuaria.
 */
const MENSAJES: Record<string, string> = {
  invalid_credentials: "El correo o la contraseña no son correctos.",
  email_not_confirmed: "Todavía no confirmaste tu correo. Revisa la invitación que te llegó.",
  user_banned: "Esta cuenta está desactivada. Habla con la administración.",
  weak_password: "La contraseña es muy débil: usa al menos 10 caracteres, con letras y números.",
  same_password: "La contraseña nueva debe ser distinta de la anterior.",
  mfa_verification_failed: "El código no es correcto o ya venció. Prueba con el código nuevo.",
  mfa_challenge_expired: "El código venció. Escribe el código que aparece ahora en tu app.",
  over_request_rate_limit: "Hiciste demasiados intentos. Espera unos minutos y prueba de nuevo.",
  over_email_send_rate_limit: "Ya enviamos varios correos. Espera unos minutos y prueba de nuevo.",
  session_not_found: "Tu sesión terminó. Vuelve a entrar.",
  signup_disabled: "Las cuentas se crean solo por invitación de la administración.",
};

export const MENSAJE_GENERAL = "No se pudo completar. Revisa tu conexión e intenta de nuevo.";

export function mensajeDeError(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    const codigo = String((error as { code: unknown }).code);
    if (codigo in MENSAJES) return MENSAJES[codigo]!;
  }
  return MENSAJE_GENERAL;
}

/** Reglas de contraseña (las mismas de supabase/config.jsonc). */
export function revisarContrasena(contrasena: string, confirmacion: string): string | null {
  if (contrasena.length < 10) return "Usa al menos 10 caracteres.";
  if (!/[a-zA-Z]/.test(contrasena) || !/\d/.test(contrasena)) {
    return "Combina letras y números.";
  }
  if (contrasena !== confirmacion) return "Las dos contraseñas no coinciden.";
  return null;
}
