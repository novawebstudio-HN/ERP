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
|                  | `conciliaciones`                               | Qué depósito respalda cada pago (y quién lo deshizo).        |
|                  | `cierres_mes`                                  | Meses cerrados con su cuadre congelado.                      |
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

| Función                                    | Quién                           | Qué hace                                                                                   |
| ------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------ |
| `directorio_garita()`                      | Guardia, administración y Junta | Casas con contacto principal y placas, **sin** teléfonos ni correos.                       |
| `puede_administrar()`                      | Cualquier sesión                | `true` solo para la administración con MFA (la usa `invitar-usuario`).                     |
| `generar_cargos_del_mes(periodo)`          | Administración y tarea mensual  | Crea los cargos del mes (casas ocupadas × conceptos activos). Idempotente; nunca a futuro. |
| `aprobar_pago(pago)`                       | Administración                  | Aprueba una transferencia y la aplica a los cargos más antiguos.                           |
| `rechazar_pago(pago, motivo)`              | Administración                  | Rechaza una transferencia en revisión (motivo obligatorio).                                |
| `registrar_efectivo(casa, centavos, nota)` | Administración                  | Registra efectivo aprobado al instante y emite el recibo numerado (sin huecos).            |
| `anular_pago(pago, motivo)`                | Administración                  | Anula un pago aprobado: sus cargos vuelven a deber. El recibo se conserva.                 |
| `anular_cargo(cargo, motivo)`              | Administración                  | Anula un cargo cobrado por error; lo pagado vuelve a saldo a favor.                        |
| `enviar_regla_a_firmas(regla)`             | Administración                  | Pasa un borrador a "esperando firmas". Desde ahí ya no se edita.                           |
| `vencer_reglas_descuento()`                | Tarea diaria                    | Marca como vencidas las reglas activas cuya vigencia terminó.                              |
| `emitir_pase_residente(casa?)`             | Residente                       | Devuelve su pase personal vigente o emite uno nuevo (vale `vigencia_pase_residente_dias`). |
| `datos_para_firmar_pase(pase)`             | Edge Function `firmar-pase`     | Datos del pase a firmar, si quien llama puede obtenerlo (su casa, o la administración).    |
| `estado_garita()`                          | Guardia, administración, Junta  | Revocados, usados y visitas esperadas para validar sin conexión. Sin montos.               |
| `marcar_evento_revisado(evento, nota)`     | Administración                  | Cierra la revisión de un movimiento marcado por el sistema (nota obligatoria).             |
| `importar_extracto(...)`                   | Administración                  | Guarda un extracto del BAC (revisa cuenta, saldos y duplicados) y concilia lo exacto.      |
| `conciliar_pendientes()`                   | Administración                  | Vuelve a buscar coincidencias exactas entre transferencias aprobadas y depósitos.          |
| `sugerencias_conciliacion()`               | Administración                  | Pares posibles (mismo monto, fechas compatibles) para confirmar a mano.                    |
| `verificar_con_movimiento(pago, mov.)`     | Administración                  | Confirma a mano que un depósito respalda una transferencia aprobada.                       |
| `deshacer_verificacion(pago, motivo)`      | Administración                  | Quita el respaldo del banco a un pago (motivo obligatorio; el par no se vuelve a unir).    |
| `resumen_del_mes(periodo)`                 | Administración y Junta          | Cuadre del mes: cargado, descontado, cobrado, pendiente, recibido y verificado.            |
| `cerrar_mes(periodo)`                      | Administración                  | Cierra un mes ya terminado y guarda su cuadre. No se deshace.                              |

### Descuentos: multifirma

- La administración crea la regla **en borrador** (solo los borradores se
  editan) y la envía a firmas con `enviar_regla_a_firmas`.
- Cada miembro de la Junta firma **con su propio usuario, su propio cargo y
  MFA** (una firma por cargo). Un trigger activa la regla al llegar la tercera
  aprobación y la rechaza con el primer rechazo (que exige comentario).
- Una regla activa, rechazada o vencida no se edita ni recibe más firmas.
- Al activarse se aplica a los cargos de su vigencia que aún deben; cada mes se
  aplica al generar los cargos, **antes** del saldo a favor. Porcentaje sobre el
  monto del cargo; monto fijo por cada cargo. Nunca más de lo que el cargo debe.
- `descuentos_aplicados` no se escribe a mano: solo lo llenan estas funciones.

### Garita: pases QR y modo sin conexión

Detalle completo en [`garita.md`](garita.md).

- El residente crea pases de **visita** de su casa (insert con RLS) y pide su
  pase de **residente** con `emitir_pase_residente`. Ninguno puede alargar la
  vigencia de un pase: solo revocarlo (columnas `revocado_en` y motivo).
- Los eventos (`eventos_acceso`) los inserta el guardia a su nombre. Un trigger
  pone la hora de sincronización y decide si **requieren revisión**: pase de un
  solo uso usado dos veces (se marcan las dos entradas), pase revocado o fuera de
  vigencia, o reloj del celular adelantado. Nadie edita eventos: la revisión se
  cierra con `marcar_evento_revisado`.
- Al terminar una residencia, sus pases de residente se revocan (al momento y
  con la tarea diaria `revocar-pases-sin-residencia`).
- La clave privada Ed25519 está cifrada en **Supabase Vault** y solo la lee la
  Edge Function con la clave `service_role` (`claves_firma_pases`). Las claves
  públicas están en `configuracion.pases_claves_publicas`.

### Cobros: cómo se mueve el dinero

- **Solo por funciones.** Nadie (ni la administración) puede hacer `UPDATE` a
  `pagos` o `cargos`, ni insertar asignaciones o recibos directamente: todo pasa
  por las funciones de arriba, así la asignación, el recibo y la bitácora van
  siempre juntos en la misma transacción.
- **Los más antiguos primero.** Un pago aprobado se aplica a los cargos con
  saldo del mes más antiguo al más nuevo. Lo que sobra queda como **saldo a
  favor** y se aplica solo cuando se genera el cargo del mes siguiente (nunca a
  meses futuros).
- **Tarea mensual.** `pg_cron` ejecuta `generar_cargos_del_mes()` el día 1 a las
  00:15 de Honduras (`generar-cargos-mensuales`).
- **Comprobantes.** Bucket **privado** `comprobantes` (máximo 10 MB; fotos o
  PDF). Ruta `<casa_id>/<archivo>`: el residente solo sube a la carpeta de su
  casa; la administración y la Junta los ven con enlaces firmados de 10 minutos.
- **Recibido no es verificado.** Aprobar un comprobante no prueba que el dinero
  llegó; eso lo confirma la conciliación con el extracto del banco
  (`docs/conciliacion-y-reportes.md`).
- **Mes cerrado.** Con el mes cerrado (`cierres_mes`), la base rechaza cargos
  nuevos de ese mes, cambios de montos o fechas, anulaciones de sus cargos y de
  los pagos recibidos en él, y los descuentos nuevos sobre sus cargos.

## Quién puede hacer qué

"MFA" significa que la sesión pasó por el segundo factor (`aal2`). Sin MFA, la
administración y la Junta **no ven nada administrativo**, aunque tengan el rol.

|                        | Residente                                   | Guardia                      | Administración (MFA)  | Junta (MFA)              |
| ---------------------- | ------------------------------------------- | ---------------------------- | --------------------- | ------------------------ |
| Casas                  | Las suyas                                   | Todas                        | Todas, crea y edita   | Todas                    |
| Datos personales       | Los suyos y los de quienes viven en su casa | Solo los suyos               | Todos                 | Todos                    |
| Cargos, pagos, saldos  | De su casa                                  | **Nada**                     | Todos (con funciones) | Todos (lectura)          |
| Reportar transferencia | Solo de su casa y en revisión               | No                           | Aprueba o rechaza     | No                       |
| Efectivo en oficina    | No                                          | No                           | Sí                    | No                       |
| Extractos del banco    | No                                          | No                           | Importa y lee         | Lee                      |
| Conciliación           | Ve si su pago está verificado               | No                           | Verifica y deshace    | Lee                      |
| Cierre de mes          | No                                          | No                           | Cierra                | Lee                      |
| Reglas de descuento    | No                                          | No                           | Crea y edita          | Lee                      |
| Firmas de descuento    | No                                          | No                           | No                    | Solo con su propio cargo |
| Vehículos y directorio | Los de su casa                              | Todos (directorio)           | Todos                 | Todos                    |
| Pases QR               | Crea visitas de su casa y las revoca        | Lee todos                    | Todos                 | Lee                      |
| Eventos de acceso      | De su casa                                  | Registra (a su nombre) y lee | Lee y revisa          | Lee                      |
| Bitácora               | No                                          | No                           | Lee                   | Lee                      |
| Borrar cualquier cosa  | No                                          | No                           | No                    | No                       |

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
