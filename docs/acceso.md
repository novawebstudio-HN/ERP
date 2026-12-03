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

## Proyecto de Supabase en la nube (producción)

- Proyecto: **`las-colinas`** (ref `kfwbalrqwxqabrtyjgcw`), región `us-east-1`,
  plan gratis. Creado el 2026-12-03 en la organización de Supabase de Eduardo.
- API: `https://kfwbalrqwxqabrtyjgcw.supabase.co`.
- Las 9 migraciones de `supabase/migrations` están aplicadas con las mismas
  versiones que los archivos (así `npx supabase db push` solo aplica las nuevas).
  **No** se cargó `seed.sql`: en producción no hay datos ficticios.
- La función `invitar-usuario` está publicada.
- GitHub Pages compila con la URL y la clave **publicable** de este proyecto
  (`.github/workflows/pages.yml`). Son valores públicos: van dentro del
  JavaScript del navegador y la seguridad la dan las políticas RLS. Si se crean
  variables del repositorio con el mismo nombre, esas mandan.

### Ajustes que se hacen en el panel de Supabase (una sola vez)

Estos ajustes de Auth no se pueden hacer desde el código; se hacen en
<https://supabase.com/dashboard/project/kfwbalrqwxqabrtyjgcw>.

1. **Authentication → Sign In / Providers:** desactivar _Allow new users to sign up_.
   Nadie se registra por su cuenta: solo por invitación.
2. **Authentication → URL Configuration:**
   - Site URL: `https://novawebstudio-hn.github.io/ERP/`
   - Redirect URLs: `https://novawebstudio-hn.github.io/ERP/**`
3. **Authentication → Emails → Templates:** pegar `supabase/plantillas/invitacion.html`
   en _Invite user_ (asunto: «Invitación a Las Colinas») y `recuperacion.html` en
   _Reset password_ (asunto: «Cambia tu contraseña de Las Colinas»).
4. **Authentication → Policies / Passwords:** longitud mínima 10, con letras y números.
5. **Authentication → Multi-Factor:** confirmar que **TOTP** esté activado.
6. **Authentication → SMTP:** configurar un proveedor de correo (decisión #11).
   El correo incluido en Supabase envía muy pocos correos por hora y, en
   proyectos nuevos, solo a los correos de los miembros de la organización.

### Primera cuenta de administración

1. En **Authentication → Users → Invite user**, invitar el correo de la persona.
2. Asignarle el rol en el **SQL Editor**:

   ```sql
   insert into public.roles_usuario (perfil_id, rol)
   select id, 'administrador' from public.perfiles where correo = '<correo>';
   ```

3. La persona abre el correo, crea su contraseña (el enlace del panel lleva a la
   página principal; la app lo reconoce y la manda a «Crea tu contraseña») y, al entrar, registra su app
   autenticadora (MFA). Desde ahí ya puede crear las casas e invitar a los demás.
