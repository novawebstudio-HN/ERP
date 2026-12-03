# Conciliación con el BAC, reportes y cierre de mes

Cómo se verifica que el dinero llegó, qué reportes hay y qué significa cerrar
un mes (CLAUDE.md, reglas de cobros).

## Piezas

| Pieza                    | Dónde                                                               |
| ------------------------ | ------------------------------------------------------------------- |
| Reglas en la base        | `supabase/migrations/20261203001300_conciliacion_y_cierre.sql`      |
| Pruebas de la base       | `supabase/tests/06_conciliacion.test.sql`                           |
| Lector del extracto      | `src/lib/banco/extracto-bac.ts` (corre en el navegador)             |
| Extracto de prueba       | `src/lib/banco/extracto-de-prueba.ts` (datos **inventados**)        |
| Excel sin dependencias   | `src/lib/excel.ts` (escribe `.xlsx`, lee `.xlsx` y `.csv`)          |
| Cálculos de los reportes | `src/lib/reportes.ts`                                               |
| Importador de residentes | `src/lib/importador.ts` y `src/app/admin/importar/`                 |
| Pantallas                | `src/app/admin/conciliacion/`, `cierres/`, `reportes/`, `bitacora/` |
| Pantallas de la Junta    | `src/app/junta/reportes/` y `src/app/junta/bitacora/` (lectura)     |

## Conciliación

1. El residente reporta su transferencia y, si quiere, escribe el **número de
   referencia del banco** (el que dice «Referencia» o «Autorización» en su
   comprobante). Se pide porque el CSV del BAC no trae la descripción que el
   residente escribe en la transferencia.
2. La administración aprueba el comprobante. Eso es **recibido**, todavía no
   **verificado**.
3. La administración descarga el estado de cuenta del BAC en CSV y lo sube en
   **Conciliación**. El navegador lo lee y muestra un resumen; la base lo vuelve
   a revisar todo:
   - que sea de la cuenta de cobro (si `cuenta_cobro_ultimos_cuatro` tiene valor);
   - que no se haya importado antes (huella SHA-256 del archivo);
   - que los saldos cuadren fila por fila (un archivo editado no pasa);
   - cada movimiento tiene su propia huella: si dos extractos se traslapan, los
     movimientos repetidos no se duplican.
4. Al importar, la base **verifica sola** las coincidencias exactas:
   - mismo monto;
   - mismo número de referencia (el que escribió el residente, o la referencia
     del pago si solo tiene números);
   - el depósito es de hasta 60 días antes o 3 días después del reporte;
   - es la **única** opción en los dos sentidos (un pago con un solo depósito
     posible y viceversa).
5. Lo demás aparece como **sugerencia** (mismo monto y fechas compatibles) y la
   administración la confirma a mano.
6. **Deshacer** pide motivo. El pago sigue aprobado; solo pierde el respaldo del
   banco. Ese par ya no se vuelve a unir solo ni se vuelve a sugerir.

Todo queda en `conciliaciones` (quién, cuándo, automática o manual, y quién la
deshizo) y en la bitácora.

## Reportes

En **Reportes** (administración y Junta), cada uno se descarga en Excel:

- **Casas en mora:** casas con cargos vencidos, meses de atraso, desde cuándo,
  monto vencido y contacto principal.
- **Pagos recibidos** en un rango de fechas: totales por método, cuántas
  transferencias están verificadas con el banco y el detalle de cada pago.
- **Descuentos aplicados:** total por regla, casas y cargos.
- **Cuadre del mes:** cargado, descontado, cobrado, pendiente, recibido por
  método, verificado con el banco, recibos emitidos, pagos anulados y depósitos
  sin pago.

**Bitácora:** cada cambio en la base, con quién y cuándo, filtrable por tabla y
fechas. Nadie la puede editar ni borrar.

## Cierre de mes

En **Cierre de mes** la administración revisa el cuadre de un mes que ya
terminó y lo cierra. Al cerrar se guarda el cuadre tal como estaba
(`cierres_mes.resumen`) y desde ese momento la base rechaza:

- cargos nuevos de ese mes, y cambios de monto, casa, concepto o vencimiento de
  sus cargos;
- anular sus cargos;
- anular un pago recibido en ese mes;
- descuentos nuevos sobre sus cargos.

Un pago nuevo **sí** puede saldar una deuda de un mes cerrado: eso no cambia
las cifras del cierre, solo el estado del cargo. Un cierre no se deshace. Cómo
corregir un error encontrado después está pendiente (decisión abierta n.º 23).

## Importar casas y residentes

Para la carga inicial: **Importar** descarga una plantilla CSV (una fila por
persona), la administración la llena en Excel y la sube. La app muestra una
vista previa y **no importa nada si hay un error**. Al confirmar crea las casas
que faltan e invita a cada persona (como en **Personas**). Subir el mismo
archivo otra vez no duplica nada, así que si se corta a la mitad se repite.

El correo incluido con Supabase solo envía unos pocos mensajes por hora: para
invitar a toda la colonia de una vez hay que configurar un servicio de correo
(decisión abierta n.º 11).
