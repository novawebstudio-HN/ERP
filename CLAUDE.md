# Las Colinas — Sistema Integral de Gestión Residencial

Documento de arranque para Claude Code. Léelo completo antes de escribir código. Este archivo vive en la raíz del repo y se mantiene actualizado.

## 1. Cómo trabajar conmigo

- Me llamo Eduardo. Háblame **solo en español**.
- **Todo el proyecto va en español:** código (variables, funciones, componentes), nombres de tablas y columnas, commits, comentarios, documentación y todo texto visible al usuario (español de Honduras). Solo quedan en inglés los nombres que impone la tecnología y no se pueden cambiar (`page.tsx`, `layout.tsx`, `package.json`, palabras reservadas de SQL o TypeScript, opciones de herramientas).
- Trabaja por **hitos** (sección 8). Al inicio de cada hito propón un plan corto, espera mi OK y luego construye. Al terminar: resumen, cómo probarlo y qué quedó pendiente.
- Un commit por cambio lógico, con mensajes claros en español. Nunca subas secretos: usa `.env.local` y mantén `.env.example` al día. **El repositorio es público.**
- Si falta un dato de negocio (montos, nomenclatura de casas, etc.), no te detengas: usa un valor configurable con placeholder, anótalo en `docs/decisiones-abiertas.md` y sigue.
- No agregues funciones fuera del alcance de la Fase 1 sin preguntarme.
- Next.js 16 trae cambios respecto a versiones anteriores: antes de usar una API de Next, revisa la guía correspondiente en `node_modules/next/dist/docs/`.

## 1b. Repositorio y entornos

- Repositorio: **`novawebstudio-HN/ERP`** (público, porque GitHub Pages gratis lo requiere).
- Se trabaja en ramas y se integra con pull requests a `main`. Cada push a `main` publica en GitHub Pages.
- **Claude une los PR automáticamente** cuando todo el CI está en verde (decisión de Eduardo, 2026-12-03). No hace falta preguntar antes de unir.
- El CI de GitHub Actions corre en cada PR. Las mismas verificaciones se corren localmente con `npm run verificar` (lint, formato, tipos y pruebas unitarias) y `npm run pruebas:e2e`.
- Supabase local (`npm run supabase:iniciar`) necesita **Docker Desktop** u OrbStack en la Mac. Si no está instalado, dime qué instalar y espera. No cambies a otra base de datos.

## 2. Qué estamos construyendo

Una **PWA** (web app instalable) para la Colonia Las Colinas, San Pedro Sula, Honduras. Un solo código con vistas para cuatro roles. Reemplaza una PC local donde hoy se llevan los cobros.

Principios que no se negocian:

1. **La colonia es dueña del sistema.** Código y documentación completos y entendibles por otro desarrollador.
2. **Todo se organiza por casa, no por persona.** Los inquilinos entran y salen; el historial de la casa se conserva.
3. **Nada se borra.** Los pagos y descuentos se anulan con motivo y todo queda en la bitácora de auditoría.
4. **Seguridad en la base de datos**, no solo en la interfaz (Row Level Security en todas las tablas).
5. **La garita funciona sin internet.**

## 3. Stack

| Capa                | Tecnología                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend            | Next.js 16 (App Router) con **exportación estática** (`output: "export"`) + TypeScript (strict) + Tailwind CSS 4                                                                             |
| PWA                 | Web App Manifest + service worker con Serwist (`src/sw/sw.ts`, compilado después del build)                                                                                                  |
| Backend             | Supabase: Postgres, Auth (con MFA TOTP), Storage, Edge Functions, pg_cron                                                                                                                    |
| Lógica con secretos | Supabase Edge Functions (firma de QR, invitaciones). El extracto del BAC se lee en el navegador y la base lo revisa de nuevo (`importar_extracto`). No hay servidor de Next.js.              |
| Offline (garita)    | IndexedDB (Dexie) + verificación local de QR firmados                                                                                                                                        |
| Firma de QR         | Ed25519 (JWT `EdDSA`). Clave privada cifrada en Supabase Vault, solo la lee la Edge Function `firmar-pase`; la pública la guarda la app del guardia y verifica con `jose` (`docs/garita.md`) |
| Pruebas             | Vitest (unitarias, `*.prueba.ts(x)`), pgTAP o pruebas SQL para RLS, Playwright (e2e, `e2e/*.e2e.ts`)                                                                                         |
| CI                  | GitHub Actions: lint, tipos, pruebas, e2e, CodeQL (SAST), Dependabot                                                                                                                         |
| Deploy              | GitHub Pages (`https://novawebstudio-hn.github.io/ERP/`) + Supabase (proyecto de producción y uno de staging). Cloudflare Pages queda como alternativa (ver `docs/decisiones-abiertas.md`).  |

Desarrollo local con **Supabase CLI** (`npx supabase`) y migraciones versionadas en `supabase/migrations`.

Consecuencias de la exportación estática: no usar Server Actions, cookies del servidor, `proxy`/middleware, rutas dinámicas sin `generateStaticParams`, ni cabeceras de Next. La protección de rutas por rol en la interfaz es comodidad; la seguridad real son las políticas RLS.

## 4. Roles

| Rol           | Puede                                                                                                                                                                               |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| residente     | Ver su casa, estado de cuenta e historial; subir comprobantes; ver y compartir sus pases QR.                                                                                        |
| guardia       | Escanear y validar QR (también sin conexión), registrar entradas y salidas, buscar por casa o placa. No ve montos ni pagos.                                                         |
| administrador | Gestionar casas y residentes, aprobar o rechazar comprobantes, registrar efectivo en oficina con recibo, anular con motivo, reportes y exportaciones, proponer reglas de descuento. |
| junta         | Junta Directiva con cargo presidente, secretario o tesorero. Aprobar o rechazar reglas de descuento y ver reportes y bitácora.                                                      |

- Administrador y Junta requieren **MFA (TOTP)** obligatorio.
- Un usuario puede tener más de un rol (por ejemplo, un miembro de la Junta que también es residente).
- Altas por **invitación**: el administrador invita por correo o teléfono y vincula a la persona con su casa.

## 5. Modelo de datos (punto de partida)

> **Nota:** esta lista es la referencia conceptual original. El modelo real, **en español**, está en `supabase/migrations` y se explica en [`docs/base-de-datos.md`](docs/base-de-datos.md) (tablas, permisos por rol, datos de prueba). Se agregó `vehiculos` para buscar por placa en la garita.

Montos en **centavos de lempira (integer)**. Fechas en `timestamptz`; la zona horaria de negocio es `America/Tegucigalpa`.

- `houses`: id, code (ej. "B-14"), block, address_note, status (`occupied` / `vacant`), created_at
- `profiles`: id (= auth.users.id), full_name, phone, email
- `user_roles`: profile_id, role, board_position (nullable), active
- `residencies`: id, house_id, profile_id, kind (`owner` / `tenant`), start_date, end_date (nullable), is_primary_contact
- `charge_concepts`: id, code (`waste_collection`, `hoa_fee`), name_es, default_amount_cents, active
- `charges`: id, house_id, concept_id, period (primer día del mes), amount_cents, due_date, status (`pending` / `partial` / `paid` / `voided`). Único por (house, concept, period).
- `payments`: id, house_id, amount_cents, method (`transfer` / `cash_office` / `card`), reference, receipt_image_path (nullable), status (`pending_review` / `approved` / `rejected` / `voided`), submitted_by, reviewed_by, reviewed_at, rejection_reason, void_reason
- `bank_statements` y `bank_movements`: extractos del BAC importados y sus movimientos (fecha, monto en centavos, referencia, descripción, hash para evitar duplicados).
- En `payments`, agrega `bank_movement_id` (nullable, **UNIQUE**: un movimiento del banco verifica un solo pago) y `bank_verified_at`.
- `payment_allocations`: payment_id, charge_id, amount_cents. Un pago aprobado se aplica a los cargos más antiguos primero; el sobrante queda como saldo a favor de la casa.
- `office_receipts`: id, payment_id, receipt_number (secuencial, sin huecos), issued_by, issued_at
- `discount_rules`: id, name, description, kind (`percent` / `fixed`), value, scope (concepto, casas o todas), valid_from, valid_to, status (`draft` / `pending_signatures` / `active` / `rejected` / `expired`), created_by
- `discount_signatures`: rule_id, board_position, profile_id, decision (`approve` / `reject`), comment, signed_at. Único por (rule_id, board_position).
- `applied_discounts`: rule_id, charge_id, amount_cents
- `access_passes`: id (jti), house_id, kind (`resident` / `visitor`), visitor_name, plate, valid_from, valid_to, single_use, issued_by, revoked_at
- `access_events`: id, pass_id (nullable), house_id, direction (`in` / `out`), guard_profile_id, device_id, occurred_at, synced_at, offline (bool), note
- `guard_devices`: id, name, registered_by, last_sync_at, active
- `audit_log`: id, actor_profile_id, action, entity, entity_id, before (jsonb), after (jsonb), created_at. **Solo inserción**: llenado por triggers y sin permisos de UPDATE ni DELETE para nadie.

## 6. Reglas de negocio clave

**Cargos**

- Un job mensual (pg_cron) genera los cargos de cada casa ocupada por concepto activo. Debe ser idempotente.
- La mora se calcula a partir de los cargos vencidos con saldo.

**Pagos**

- Métodos: transferencia, efectivo en oficina y (Fase 2) tarjeta.
- Transferencia: el residente sube la foto del comprobante con una referencia sugerida por casa (ej. `B14-2026-12`). El administrador aprueba o rechaza con motivo.
- Efectivo en oficina: solo el administrador lo registra. Se aprueba al instante y emite un recibo numerado que se puede enviar por WhatsApp o correo.
- Se permiten pagos adelantados y abonos parciales.
- Las anulaciones requieren motivo y revierten las asignaciones del pago.
- **Recibido no es verificado.** Que el administrador apruebe un comprobante no prueba que el dinero llegó. Una transferencia queda verificada cuando un movimiento del extracto del BAC la respalda. Las coincidencias exactas (mismo monto y mismo número de referencia del banco, con una sola opción posible) se confirman solas; las demás se muestran como sugerencias que la administración confirma. Un par que alguien deshizo nunca se vuelve a unir solo.
- **Un mes cerrado no se modifica.** Las correcciones entran como ajuste en el mes siguiente.

**Descuentos (multifirma)**

- El administrador crea la regla en borrador y la envía a firmas pendientes.
- Se activa solo con las **3 aprobaciones** (presidente, secretario y tesorero), cada una desde su propio usuario con MFA.
- Un solo rechazo la pasa a rechazada con comentario. Una regla activa no se edita: se crea otra.
- Esta lógica se hace cumplir en la base de datos (funciones y triggers), no solo en la interfaz.

**Pases QR y garita**

- Token compacto firmado con Ed25519. Contiene jti, casa, tipo, válido desde, válido hasta y uso único, y viaja como QR.
- Los pases de visita los crea el residente. Los pases de residente se emiten o renuevan automáticamente al aprobarse un pago (ver la decisión abierta abajo).
- La app del guardia verifica la firma localmente con la clave pública. Guarda en IndexedDB los jti usados, las revocaciones y los eventos, y sincroniza al volver la conexión. Muestra con claridad si está **En línea** o **Sin conexión** (componente `IndicadorConexion`).
- Al sincronizar, el servidor detecta usos duplicados de un pase de un solo uso y los marca para revisión.

**Decisión abierta (no implementar el bloqueo sin mi confirmación)**
Cómo se relaciona la mora con el acceso del residente. Por defecto, la mora **no** bloquea la entrada del residente a su casa. Deja un ajuste `bloquear_pase_residente_con_mora = false` y documenta la decisión en `docs/decisiones-abiertas.md`.

## 7. Diseño

- Mobile-first para residente y guardia; panel de escritorio para administrador y Junta (menú lateral que se apila en el celular).
- Colores (definidos como tokens en `src/app/globals.css`, se usan como `bg-primario`, `text-texto-secundario`, etc.):
  - Verde primario `#1F6B4F` (`primario`)
  - Fondo `#F4F6F3` (`fondo`)
  - Texto `#14211B` (`texto`)
  - Texto secundario `#56625B` (`texto-secundario`)
  - Alerta pendiente: fondo `#FDE7D3` con texto `#8A3A06` (`alerta-fondo`, `alerta-texto`)
  - Éxito: fondo `#DDEFE6` con texto `#14503A` (`exito-fondo`, `exito-texto`)
  - Garita en tema oscuro: `#111A16` (`garita`)
- Tipografía: Inter para el cuerpo y Space Grotesk para los títulos (empaquetadas con `@fontsource-variable`, funcionan sin internet).
- Pantallas de referencia del mockup:
  - Residente: Inicio (estado del tren de aseo y accesos rápidos), Pagos (métodos, subir comprobante e historial) y Visitas (crear pase QR y compartir por WhatsApp).
  - Guardia: escanear QR, buscar, lista de esperados y registrar visita sin anuncio.
  - Administrador: indicadores (casas, al día, en mora, recaudado), tabla de estado por casa y bandeja de transferencias por revisar.
- Accesibilidad: botones de al menos 44 px, contraste AA, `<button>` y `<label>` reales.

## 8. Hitos de la Fase 1

1. **H0 — Base del proyecto:** repo, Next.js, Tailwind, PWA instalable, Supabase local, CI (lint, tipos, pruebas, e2e, CodeQL), Dependabot, publicación en GitHub Pages, `.env.example` y README de instalación.
2. **H1 — Base de datos:** migraciones del modelo, RLS en todas las tablas, triggers de auditoría, seed con casas y usuarios de prueba por rol, y **pruebas de RLS** (un residente no puede leer otra casa; el guardia no ve montos).
3. **H2 — Acceso y roles:** login, invitaciones, vínculo con la casa, MFA obligatorio para administrador y Junta, y rutas protegidas por rol.
4. **H3 — Cobros:** job mensual de cargos, estado de cuenta del residente, subida de comprobante (bucket privado y URLs firmadas), bandeja de aprobación, efectivo en oficina con recibo numerado, asignación de pagos, anulaciones.
5. **H4 — Descuentos multifirma:** flujo completo con pruebas de que no se activa sin las 3 firmas.
6. **H5 — QR y garita offline:** emisión y firma de pases, escáner con la cámara, validación local, cola offline, sincronización y detección de duplicados. Prueba e2e del modo sin conexión.
7. **H6 — Reportes, conciliación y migración:** mora por casa, pagos por periodo y método, descuentos aplicados, exportación a Excel, importación del extracto del BAC con conciliación contra las transferencias (portando la lógica de Sistema-Pagos, sección 11), cierre de mes, e importador de los datos de la PC local desde una plantilla CSV o Excel.
8. **H7 — Cierre:** revisión de seguridad (CodeQL limpio y escaneo DAST básico con OWASP ZAP contra staging), respaldos documentados con prueba de restauración, `docs/manual-usuario.md`, `docs/runbook.md` y entrega.

**Fuera de alcance (Fase 2):** pago con tarjeta en línea, reservas de áreas comunes, huella o biometría, anuncios y notificaciones por WhatsApp, panel de indicadores para la Junta. Diseña el modelo para que se puedan agregar sin rehacer nada.

## 9. Definición de terminado (cada hito)

- Funciona en el celular (Android y iPhone) y en escritorio.
- `npm run verificar` y `npm run pruebas:e2e` pasan, y el CI está en verde.
- Las políticas RLS nuevas tienen pruebas.
- Las acciones sensibles quedan en la bitácora de auditoría.
- El README y `docs/` están al día.

## 10. Datos que aún no tengo (usar placeholders configurables)

- Monto mensual del tren de aseo y de la cuota del patronato, y fecha de vencimiento.
- Número de casas y cómo se nombran (bloques o calles).
- Formato de los datos actuales de la PC local.
- Cuentas bancarias del patronato para transferencias.
- Cantidad de garitas y dispositivos.

## 11. Reutilizar de Sistema-Pagos (solo como referencia)

Existe un proyecto anterior mío, `sistemas-pagos/Sistema-Pagos`: cobros por WhatsApp con OCR, base de datos Turso y conciliación contra el extracto del BAC. **No es este proyecto ni se modifica.** Algunas piezas ya están resueltas y probadas, así que conviene portarlas en vez de reescribirlas.

- Clónalo como referencia de solo lectura **fuera** de esta carpeta:
  `git clone --depth 1 https://github.com/sistemas-pagos/Sistema-Pagos ../Sistema-Pagos-ref`
- **Portar, adaptado a Supabase y TypeScript de este proyecto, con sus pruebas:**
  - `src/bank/bac-csv.ts` y `docs/EXTRACTO_BANCARIO.md`: el CSV del BAC trae tres secciones distintas y hay que desconfiar de él.
  - La lógica de conciliación (`src/services/reconciliation.ts` y `conciliacion*.ts`).
  - Cobro en efectivo con recibo (`cobro-efectivo.ts`) y cierre de mes (`cierre-mes.ts`).
  - Asignación de pagos a meses (`period-assignment.ts`): el mes más antiguo sin pagar, nunca meses futuros.
  - Las invariantes de la sección 3 de su `docs/PLAN.md` que apliquen: recibido no es verificado, un movimiento verifica un pago, centavos enteros, eventos inalterables, mes cerrado, recibos sin reutilizar.
- **No portar:** WhatsApp, OCR, Turso ni GitHub Actions como motor de procesamiento. Ese repo descarta las imágenes de los comprobantes; aquí sí se guardan, en un bucket privado, porque el administrador las revisa.
- Antes de portar algo, dime qué archivo vas a traer y cómo lo vas a adaptar.
