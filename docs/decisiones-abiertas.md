# Decisiones abiertas

Datos de negocio y decisiones que todavía no están definidas. Mientras tanto se
usan valores configurables con un valor provisional. Cuando se decida algo, se
actualiza aquí con la fecha y quién lo decidió.

| #   | Tema                                                                             | Valor provisional                                                                                | Estado                                                                                                                      |
| --- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 1   | ¿La mora bloquea el pase QR del residente?                                       | `configuracion.bloquear_pase_residente_con_mora = false` (la mora **no** bloquea la entrada)     | Pendiente de Eduardo. No implementar el bloqueo sin confirmación.                                                           |
| 2   | Hosting de producción: GitHub Pages o Cloudflare Pages                           | GitHub Pages (`/ERP`)                                                                            | Pendiente. Ver nota A. Decidir antes del H7.                                                                                |
| 3   | Repositorio público o privado                                                    | Público (requisito de GitHub Pages gratis)                                                       | Pendiente. Con GitHub Pro (~$4/mes) Pages funciona con repo privado.                                                        |
| 4   | Monto mensual del tren de aseo                                                   | L 150 (`conceptos_cobro`, código `tren_aseo`)                                                    | Provisional, aceptado por Eduardo el 2026-12-03. Falta el monto real.                                                       |
| 5   | Monto de la cuota del patronato                                                  | L 300 (`conceptos_cobro`, código `cuota_patronato`)                                              | Provisional, aceptado por Eduardo el 2026-12-03. Falta el monto real.                                                       |
| 6   | Día de vencimiento de los cargos                                                 | Día 10 (`configuracion.dia_vencimiento`)                                                         | Provisional, aceptado por Eduardo el 2026-12-03.                                                                            |
| 7   | Número de casas y cómo se nombran (bloques o calles)                             | Códigos tipo `B-14` o `B-01`; la administración los crea en **Casas** (una o un bloque completo) | Falta el dato real.                                                                                                         |
| 8   | Formato de los datos de la PC local                                              | Plantilla CSV/Excel propia (H6)                                                                  | Falta una muestra del archivo actual.                                                                                       |
| 9   | Cuentas bancarias del patronato para transferencias                              | Texto configurable `configuracion.instrucciones_pago` (se edita en **Cobros y ajustes**)         | Falta el dato. Mientras tanto dice que se pidan los datos a la administración.                                              |
| 10  | Cantidad de garitas y dispositivos                                               | Registro libre en `dispositivos_garita`                                                          | Falta el dato.                                                                                                              |
| 11  | Proveedor de correo para invitaciones (SMTP)                                     | Correo local de Supabase en desarrollo                                                           | Pendiente. El correo incluido en Supabase solo sirve para pruebas. Opción gratis: Resend.                                   |
| 12  | Invitaciones por teléfono (SMS)                                                  | Solo correo (H2, 2026-12-03)                                                                     | Pendiente. Los SMS tienen costo por mensaje. Se puede agregar sin rehacer nada.                                             |
| 13  | Qué ve el guardia de cada casa                                                   | Código, contacto principal y placas (función `directorio_garita`); sin teléfonos ni correos      | **Decidido** por Eduardo el 2026-12-03.                                                                                     |
| 14  | ¿Quién registra los vehículos (placas) de cada casa?                             | La administración (tabla `vehiculos`)                                                            | Pendiente: ¿los residentes también deberían poder registrar los suyos?                                                      |
| 15  | Proyecto de Supabase en la nube                                                  | Producción: `las-colinas` (plan gratis, us-east-1). Staging: no existe aún                       | **Producción creada** el 2026-12-03 en la cuenta de Eduardo. Falta pasarlo a nombre de la colonia y decidir si hay staging. |
| 16  | ¿Las pantallas de demostración siguen publicadas?                                | No: se quitaron                                                                                  | **Decidido** por Eduardo el 2026-12-03: la app se construye como si ya estuviera en producción.                             |
| 17  | Qué hacer si alguien de la administración pierde su celular con el MFA           | Otra persona de la administración le quita el factor desde el panel de Supabase                  | Pendiente: ¿se agrega un flujo en la app con aprobación de la Junta?                                                        |
| 18  | ¿Un descuento devuelve dinero ya pagado? ¿El monto fijo es por cargo o por casa? | No devuelve: solo rebaja lo que el cargo aún debe. Monto fijo = por cada cargo (concepto y mes)  | Pendiente de confirmar con la Junta.                                                                                        |

## Nota A: GitHub Pages frente a Cloudflare Pages

La app se construye como sitio estático, así que funciona igual en los dos.

- **GitHub Pages:** gratis con el repo público. Sus términos dicen que no es para
  sitios dedicados a facilitar transacciones comerciales; una app de cobros de
  colonia queda en zona gris. No permite configurar cabeceras HTTP de seguridad
  (por ejemplo `Content-Security-Policy` o `Strict-Transport-Security` propias),
  y el escaneo DAST del H7 lo va a señalar.
- **Cloudflare Pages:** gratis, permite uso comercial y permite cabeceras de
  seguridad con un archivo `_headers`.
