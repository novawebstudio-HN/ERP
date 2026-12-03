# Las Colinas — Sistema Integral de Gestión Residencial

App web instalable (PWA) para la Colonia Las Colinas, San Pedro Sula, Honduras:
estado de cuenta por casa, pagos y comprobantes, descuentos aprobados por la
Junta Directiva, pases QR para visitas y control de la garita, también sin
conexión.

- Instrucciones completas del proyecto: [`CLAUDE.md`](CLAUDE.md)
- Arquitectura: [`docs/arquitectura.md`](docs/arquitectura.md)
- Base de datos y permisos por rol: [`docs/base-de-datos.md`](docs/base-de-datos.md)
- Acceso, roles, MFA e invitaciones: [`docs/acceso.md`](docs/acceso.md)
- Decisiones y datos pendientes: [`docs/decisiones-abiertas.md`](docs/decisiones-abiertas.md)

## Requisitos (Mac)

| Herramienta               | Para qué                        | Cómo instalar                                                                                        |
| ------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Node.js 22 o más nuevo    | Correr la app                   | `brew install node@22` o [nodejs.org](https://nodejs.org)                                            |
| Docker Desktop u OrbStack | Base de datos local de Supabase | [docker.com](https://www.docker.com/products/docker-desktop/) u [orbstack.dev](https://orbstack.dev) |
| Git                       | Control de versiones            | Viene con las herramientas de Xcode (`xcode-select --install`)                                       |

La herramienta de Supabase (CLI) se instala sola con el proyecto (`npx supabase`).

## Instalación

```bash
git clone https://github.com/novawebstudio-HN/ERP.git las-colinas
cd las-colinas
npm install
npx playwright install chromium   # navegador para las pruebas e2e
cp .env.example .env.local
```

### Base de datos local (Supabase)

Con Docker Desktop u OrbStack abierto:

```bash
npm run supabase:iniciar    # la primera vez descarga las imágenes (tarda unos minutos)
npm run supabase:entorno    # escribe en .env.local la URL y las claves locales
```

`supabase:entorno` llena `.env.local` con los datos del Supabase **local**; no
hace falta copiar claves a mano. Para entrar a la app usa los usuarios de prueba.

- Panel de Supabase local (Studio): <http://127.0.0.1:54323>
- Correos de prueba (Mailpit): <http://127.0.0.1:54324>
- Para apagarla: `npm run supabase:detener`
- Usuarios de prueba (ficticios, solo locales): ver [`docs/base-de-datos.md`](docs/base-de-datos.md#datos-de-prueba-solo-local)

### Correr la app

```bash
npm run dev
```

Abre <http://localhost:3000>. En modo desarrollo el service worker está
apagado, así que el modo sin conexión solo se prueba con el build:

```bash
npm run build:pages   # build igual al de GitHub Pages (ruta /ERP)
npm run servir        # http://localhost:4173/ERP/
```

## Comandos

| Comando                                           | Qué hace                                                       |
| ------------------------------------------------- | -------------------------------------------------------------- |
| `npm run dev`                                     | App en modo desarrollo.                                        |
| `npm run build`                                   | Build estático en `out/` + service worker.                     |
| `npm run build:pages`                             | Igual, pero con la ruta `/ERP` de GitHub Pages.                |
| `npm run servir`                                  | Sirve `out/` como lo haría GitHub Pages.                       |
| `npm run verificar`                               | Lint, formato, tipos y pruebas unitarias (lo mismo que el CI). |
| `npm run pruebas`                                 | Pruebas unitarias (Vitest).                                    |
| `npm run pruebas:e2e`                             | Build + pruebas e2e (Playwright): sin conexión y acceso (*).   |
| `npm run formato`                                 | Da formato al código con Prettier.                             |
| `npm run iconos`                                  | Regenera los íconos de la app en `public/iconos/`.             |
| `npm run supabase:iniciar` / `detener` / `estado` | Supabase local.                                                |
| `npm run supabase:entorno`                        | Escribe en `.env.local` los datos del Supabase local.          |
| `npm run supabase:reiniciar`                      | Recrea la base local con migraciones y datos de prueba.        |
| `npm run supabase:pruebas`                        | Pruebas de la base de datos (estructura y permisos por rol).   |
| `npm run supabase:tipos`                          | Regenera los tipos de TypeScript desde la base.                |

(*) Las pruebas de acceso (entrar, MFA, invitaciones) necesitan el Supabase
local encendido y `npm run supabase:entorno`. Sin él se saltan en tu Mac; en el
CI siempre corren.

## Publicación (GitHub Pages)

Cada push a `main` publica el sitio con el flujo
`.github/workflows/pages.yml` en <https://novawebstudio-hn.github.io/ERP/>.

Configuración de una sola vez en GitHub:

1. **Settings → Pages → Source:** elegir **GitHub Actions**.
2. El sitio se conecta al proyecto de producción de Supabase (`las-colinas`);
   la URL y la clave publicable ya vienen en el flujo (son valores públicos).
   Los ajustes de Auth del panel de Supabase están en `docs/acceso.md`.

## Seguridad

- Nunca subas `.env.local` ni ninguna clave secreta. El repositorio es público.
- La clave pública de Supabase puede estar en el navegador: la protección real
  son las políticas RLS de la base de datos.
- La clave `service_role` solo vive en las Edge Functions de Supabase. La clave
  privada de firma de los QR está cifrada en Supabase Vault y solo la lee la
  Edge Function `firmar-pase` (ver `docs/garita.md`).
- CI: lint, tipos, pruebas, CodeQL (análisis de seguridad) y Dependabot.
