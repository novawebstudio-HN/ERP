# Base de datos

La fuente de verdad son las migraciones en `supabase/migrations/`. Este documento
explica cómo está organizada y quién puede hacer qué.

## Reglas generales

- **Montos** en centavos de lempira (`integer`). L 150.00 = `15000`.
- **Fechas** en `timestamptz`; la fecha de negocio se calcula con la hora de
  Honduras (`privado.hoy_honduras()`).
- **Nada se borra.** Un trigger impide `DELETE` en todas las tablas de negocio,
  para cualquier rol. Las correcciones se hacen con anulaciones (estado + motivo).
- **Bitácora de auditoría.** Cada `INSERT` o `UPDATE` queda en
  `bitacora_auditoria` con quién lo hizo, el antes y el después. La bitácora no
  se puede modificar, borrar ni vaciar.
- **RLS en todas las tablas.** Una prueba falla si se agrega una tabla sin RLS.
- **Funciones de apoyo** en el esquema `privado`, que no se expone por la API.

## Tablas

| Grupo            | Tabla                                          | Para qué                                                     |
| ---------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| Casas y personas | `casas`                                        | Casas de la colonia (código tipo `B-14`).                    |
|                  | `perfiles`                                     | Datos de cada persona (se crea solo al registrarse en Auth). |
|                  | `roles_usuario`                                | Roles: residente, guardia, administrador, junta (con cargo). |
|                  | `residencias`                                  | Vínculo persona-casa con fecha de inicio y fin.              |
| Cobros           | `conceptos_cobro`                              | Tren de aseo, cuota del patronato y sus montos.              |
|                  | `cargos`                                       | Lo que debe cada casa por concepto y mes.                    |
|                  | `pagos`                                        | Transferencias, efectivo en oficina (y tarjeta en Fase 2).   |
|                  | `asignaciones_pago`                            | Qué parte de cada pago se aplicó a cada cargo.               |
|                  | `recibos_oficina`                              | Recibos de efectivo, numerados sin huecos.                   |
| Banco            | `extractos_bancarios`, `movimientos_bancarios` | Extractos del BAC importados.                                |
| Descuentos       | `reglas_descuento`, `reglas_descuento_casas`   | Reglas y casas a las que aplican.                            |
|                  | `firmas_descuento`                             | Una firma por cargo de la Junta y regla.                     |
|                  | `descuentos_aplicados`                         | Descuento aplicado a cada cargo.                             |
| Garita           | `vehiculos`                                    | Placas de cada casa.                                         |
|                  | `dispositivos_garita`                          | Celulares o tabletas de la garita.                           |
|                  | `pases_acceso`                                 | Pases QR de residentes y visitas (el id es el `jti` del QR). |
|                  | `eventos_acceso`                               | Entradas y salidas, incluidas las registradas sin conexión.  |
| Sistema          | `configuracion`                                | Ajustes de negocio (clave/valor).                            |
|                  | `bitacora_auditoria`                           | Registro inalterable de cambios.                             |

### Vistas

| Vista                 | Qué muestra                                                                   |
| --------------------- | ----------------------------------------------------------------------------- |
| `saldos_cargos`       | Saldo de cada cargo: monto − pagos aprobados − descuentos, y si está vencido. |
| `estado_cuenta_casas` | Por casa: pendiente, vencido (mora) y saldo a favor.                          |

Las dos usan `security_invoker`: cada usuario solo ve lo que su RLS le permite.

### Funciones públicas

| Función               | Quién                           | Qué devuelve                                                           |
| --------------------- | ------------------------------- | ---------------------------------------------------------------------- |
| `directorio_garita()` | Guardia, administración y Junta | Casas con contacto principal y placas, **sin** teléfonos ni correos.   |
| `puede_administrar()` | Cualquier sesión                | `true` solo para la administración con MFA (la usa `invitar-usuario`). |

## Quién puede hacer qué

"MFA" significa que la sesión pasó por el segundo factor (`aal2`). Sin MFA, la
administración y la Junta **no ven nada administrativo**, aunque tengan el rol.

|                        | Residente                                   | Guardia                      | Administración (MFA) | Junta (MFA)              |
| ---------------------- | ------------------------------------------- | ---------------------------- | -------------------- | ------------------------ |
| Casas                  | Las suyas                                   | Todas                        | Todas, crea y edita  | Todas                    |
| Datos personales       | Los suyos y los de quienes viven en su casa | Solo los suyos               | Todos                | Todos                    |
| Cargos, pagos, saldos  | De su casa                                  | **Nada**                     | Todos, crea y edita  | Todos (lectura)          |
| Reportar transferencia | Solo de su casa y en revisión               | No                           | Sí                   | No                       |
| Efectivo en oficina    | No                                          | No                           | Sí                   | No                       |
| Extractos del banco    | No                                          | No                           | Importa y lee        | Lee                      |
| Reglas de descuento    | No                                          | No                           | Crea y edita         | Lee                      |
| Firmas de descuento    | No                                          | No                           | No                   | Solo con su propio cargo |
| Vehículos y directorio | Los de su casa                              | Todos (directorio)           | Todos                | Todos                    |
| Pases QR               | Crea visitas de su casa y las revoca        | Lee todos                    | Todos                | Lee                      |
| Eventos de acceso      | De su casa                                  | Registra (a su nombre) y lee | Lee y revisa         | Lee                      |
| Bitácora               | No                                          | No                           | Lee                  | Lee                      |
| Borrar cualquier cosa  | No                                          | No                           | No                   | No                       |

Un residente es quien tiene una **residencia vigente hoy**. Cuando un inquilino
se va, se le pone `fecha_fin`: deja de ver la casa, pero el historial queda.

## Datos de prueba (solo local)

`supabase/seed.sql` carga datos **ficticios** al ejecutar `npm run supabase:reiniciar`:
12 casas (A-01 a A-06 y B-10 a B-15), cargos de octubre a diciembre de 2026 y
algunos pagos. Contraseña de todos: `LasColinas.Local.2026` (solo existe en la
base local).

| Correo                                               | Rol                                     |
| ---------------------------------------------------- | --------------------------------------- |
| `administracion@lascolinas.test`                     | Administración                          |
| `presidencia@lascolinas.test`                        | Junta (presidente) y residente de A-01  |
| `secretaria@lascolinas.test`                         | Junta (secretario)                      |
| `tesoreria@lascolinas.test`                          | Junta (tesorero)                        |
| `rosa@lascolinas.test`                               | Residente propietaria de B-14 (al día)  |
| `ivan@lascolinas.test`                               | Inquilino actual de B-12 (en mora)      |
| `elena@lascolinas.test`                              | Ex inquilina de B-12 (ya no ve la casa) |
| `garita1@lascolinas.test`, `garita2@lascolinas.test` | Guardias                                |

## Comandos

| Comando                      | Qué hace                                                                  |
| ---------------------------- | ------------------------------------------------------------------------- |
| `npm run supabase:reiniciar` | Borra la base local y la crea de nuevo con migraciones y datos de prueba. |
| `npm run supabase:pruebas`   | Corre las pruebas pgTAP de `supabase/tests/`.                             |
| `npm run supabase:tipos`     | Regenera `src/lib/supabase/tipos-bd.ts` desde la base local.              |

## Cómo agregar un cambio

1. Crear una migración nueva: `npx supabase migration new nombre_en_espanol`.
   Nunca editar una migración que ya se publicó.
2. Si es una tabla nueva: activar RLS, escribir sus políticas y agregarla a la
   lista de triggers comunes (auditoría y no borrar). Las pruebas de
   `01_estructura.test.sql` fallan si se olvida.
3. Agregar pruebas de permisos en `supabase/tests/`.
4. `npm run supabase:reiniciar`, `npm run supabase:pruebas` y `npm run supabase:tipos`.
