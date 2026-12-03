# Acceso, roles e invitaciones (H2)

## Cómo entra cada persona

1. Nadie se registra por su cuenta (`enable_signup = false`). La **administración
   invita** a cada persona desde la vista _Personas y accesos_ (`/admin/`).
2. A la persona le llega un correo **"Invitación a Las Colinas"**. El enlace abre
   `/nueva-contrasena/`, donde crea su contraseña (al menos 10 caracteres, con
   letras y números).
3. Después entra con su correo y contraseña en la página principal (`/`).
4. Según sus roles, la app la manda a su vista:

| Rol                   | Vista            | Verificación en dos pasos (MFA) |
| --------------------- | ---------------- | ------------------------------- |
| Residente             | `/residente/`    | No                              |
| Guardia               | `/garita/`       | No                              |
| Administración        | `/admin/`        | **Obligatoria**                 |
| Junta Directiva       | `/junta/`        | **Obligatoria**                 |
| Más de un rol         | `/elegir-vista/` | Si alguno la exige, sí          |
| Cuenta sin ningún rol | `/sin-acceso/`   | —                               |

Quien tiene un rol de administración o de Junta pasa por la verificación en dos
pasos **al entrar**, aunque también sea residente.

## Verificación en dos pasos (TOTP)

- La primera vez, `/verificacion/` muestra un QR para registrar una app
  autenticadora (Google Authenticator, Microsoft Authenticator, etc.) y la clave
  para escribirla a mano. Después solo pide el código de 6 dígitos.
- La seguridad real está en la base de datos: las políticas RLS solo le dan
  datos administrativos a una sesión `aal2` (que pasó por el segundo factor). Sin
  MFA, una cuenta de administración no ve ni modifica nada administrativo.
- Si alguien pierde su celular, otra persona de la administración debe quitarle
  el factor desde el panel de Supabase (Authentication → Users). Ver
  [`decisiones-abiertas.md`](decisiones-abiertas.md) (#17).

## Invitaciones (Edge Function `invitar-usuario`)

`supabase/functions/invitar-usuario/index.ts`:

1. Revisa con `public.puede_administrar()` que quien llama sea la administración
   **con MFA**. Si no, responde 403.
2. Valida los datos con `supabase/functions/_compartido/invitacion.ts` (el mismo
   código que usa el formulario, con pruebas en Vitest).
3. Si el cargo de la Junta ya está ocupado, se detiene **antes** de crear la cuenta.
4. Crea la cuenta y envía el correo (esto es lo único que hace con la clave
   `service_role`). Si la persona ya tenía cuenta, solo le agrega el acceso.
5. Guarda el rol y la casa **con el token de la administración**: así se aplican
   las políticas RLS y la bitácora registra quién lo hizo.

No usa librerías externas (habla con la API de Supabase con `fetch`).

## Archivos

| Archivo                                    | Qué hace                                                     |
| ------------------------------------------ | ------------------------------------------------------------ |
| `src/lib/acceso/destino.ts`                | A qué vista va cada persona según roles y MFA (con pruebas). |
| `src/lib/acceso/sesion.tsx`                | Sesión, roles y nivel de MFA (`useSesion`, `useAcceso`).     |
| `src/lib/acceso/mensajes.ts`               | Errores de Auth en español y reglas de contraseña.           |
| `src/componentes/acceso/RutaProtegida.tsx` | Muestra una vista solo con el rol y el MFA correctos.        |
| `src/app/verificacion/page.tsx`            | Registro y verificación del código TOTP.                     |
| `supabase/plantillas/*.html`               | Correos de invitación y de recuperación en español.          |

## Pruebas

- `npm run pruebas`: reglas de destino, mensajes y validación de invitaciones.
- `npm run supabase:pruebas`: `puede_administrar()` con y sin MFA.
- `npm run pruebas:e2e` (con Supabase local encendido y `npm run supabase:entorno`):
  - un residente entra, ve su casa y sale;
  - una contraseña incorrecta da un error en español;
  - sin sesión no se abre la administración;
  - el guardia ve el directorio sin montos y no puede abrir la administración;
  - la administración registra su MFA, invita a una vecina y la vecina crea su
    contraseña desde el correo y ve su casa.

## Configurar el proyecto de Supabase en la nube (una sola vez)

Mientras no exista, el sitio de GitHub Pages muestra solo la demostración
(`/demo/`) y avisa que el inicio de sesión no está disponible.

1. Crear el proyecto en <https://supabase.com> **a nombre de la colonia** (plan
   gratis). Región sugerida: la más cercana (Estados Unidos, este).
2. Aplicar las migraciones: `npx supabase link --project-ref <ref>` y
   `npx supabase db push`. **No** cargar `seed.sql` (son datos ficticios).
3. **Authentication → Sign In / Providers:** desactivar _Allow new users to sign up_.
4. **Authentication → Multi-Factor:** activar **TOTP** (gratis en todos los planes).
5. **Authentication → URL Configuration:**
   - Site URL: `https://novawebstudio-hn.github.io/ERP/`
   - Redirect URLs: `https://novawebstudio-hn.github.io/ERP/**`
6. **Authentication → Email Templates:** copiar `supabase/plantillas/invitacion.html`
   (_Invite user_) y `recuperacion.html` (_Reset password_), con sus asuntos.
7. **Authentication → SMTP:** configurar un proveedor de correo (ver decisión #11).
   El correo incluido en Supabase solo envía unos pocos correos por hora.
8. Publicar la función: `npx supabase functions deploy invitar-usuario`.
9. En GitHub, **Settings → Secrets and variables → Actions → Variables:** crear
   `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_CLAVE_PUBLICA` (valores
   públicos). El siguiente push a `main` publica la app conectada.
10. Crear la primera cuenta de administración desde el panel de Supabase
    (Authentication → Users → Invite) y asignarle el rol con el editor SQL:
    `insert into public.roles_usuario (perfil_id, rol) values ('<id>', 'administrador');`
