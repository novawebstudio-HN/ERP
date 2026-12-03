# Arquitectura

## Visión general

```
 Celular / computadora                       Supabase
┌───────────────────────────┐        ┌──────────────────────────────┐
│ PWA (Next.js estático)    │ HTTPS  │ Auth (con MFA TOTP)          │
│  - residente, guardia,    │ ─────► │ Postgres + RLS en cada tabla │
│    admin, Junta           │        │ Storage (bucket privado)     │
│  - service worker         │        │ Edge Functions (secretos)    │
│  - IndexedDB (garita)     │        │ pg_cron (cargos mensuales)   │
└───────────────────────────┘        └──────────────────────────────┘
        ▲
        │ archivos estáticos (HTML, JS, CSS)
 GitHub Pages (o Cloudflare Pages)
```

## Decisiones principales

1. **Sitio estático.** Next.js se exporta con `output: "export"` a la carpeta
   `out/`. No hay servidor de Next.js: no se usan Server Actions, cookies del
   servidor, `proxy`/middleware ni rutas dinámicas sin `generateStaticParams`.
   Así la app se puede alojar gratis en GitHub Pages o Cloudflare Pages.
2. **La seguridad vive en la base de datos.** El navegador habla directo con
   Supabase usando la clave pública. Lo que cada usuario puede ver o cambiar lo
   deciden las políticas RLS y las funciones de Postgres. La protección de rutas
   en la interfaz es solo comodidad, no seguridad.
3. **Lo que necesita secretos va en Edge Functions.** Ejemplos: firmar los pases
   QR con la clave privada Ed25519, enviar invitaciones con la clave
   `service_role` y procesar el extracto del BAC.
4. **Sin conexión.** El service worker (`src/sw/sw.ts`) guarda en el dispositivo
   los archivos de la app al instalarla. No guarda respuestas de Supabase. La
   garita guardará pases, revocaciones y eventos en IndexedDB (H5).
5. **Ruta base.** En GitHub Pages el sitio vive en `/ERP`. La variable
   `NEXT_PUBLIC_RUTA_BASE` lo controla; en local queda vacía.

## Estructura de carpetas

| Carpeta                | Contenido                                                                |
| ---------------------- | ------------------------------------------------------------------------ |
| `src/app/`             | Páginas (App Router). `src/app/demo/`: demostración con datos ficticios. |
| `src/componentes/`     | Componentes de interfaz reutilizables.                                   |
| `src/lib/`             | Configuración y clientes (por ejemplo Supabase).                         |
| `src/lib/acceso/`      | Sesión, roles, MFA y a qué vista va cada persona. Ver `docs/acceso.md`.  |
| `src/sw/`              | Service worker (se compila aparte, después del build).                   |
| `supabase/migrations/` | Migraciones SQL versionadas. Ver `docs/base-de-datos.md`.                |
| `supabase/tests/`      | Pruebas pgTAP de estructura y permisos por rol.                          |
| `supabase/functions/`  | Edge Functions (lógica con secretos), p. ej. `invitar-usuario`.          |
| `supabase/plantillas/` | Correos de Auth en español (invitación, recuperación).                   |
| `supabase/seed.sql`    | Datos ficticios para la base local.                                      |
| `e2e/`                 | Pruebas de punta a punta con Playwright.                                 |
| `scripts/`             | Scripts de build, servidor estático e íconos.                            |
| `docs/`                | Documentación del proyecto.                                              |

## Convenciones

- Todo en español: código, nombres de tablas y columnas, commits y textos.
  Solo quedan en inglés los nombres que impone la tecnología (`page.tsx`,
  `package.json`, palabras de SQL o TypeScript).
- Pruebas unitarias: `*.prueba.ts(x)` junto al archivo que prueban.
- Pruebas e2e: `e2e/*.e2e.ts`.
- Montos en centavos de lempira (enteros). Zona horaria de negocio:
  `America/Tegucigalpa`.
