# Decisiones abiertas

Datos de negocio y decisiones que todavía no están definidas. Mientras tanto se
usan valores configurables con un valor provisional. Cuando se decida algo, se
actualiza aquí con la fecha y quién lo decidió.

| #   | Tema                                                   | Valor provisional                                                              | Estado                                                                                    |
| --- | ------------------------------------------------------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| 1   | ¿La mora bloquea el pase QR del residente?             | `bloquear_pase_residente_con_mora = false` (la mora **no** bloquea la entrada) | Pendiente de Eduardo. No implementar el bloqueo sin confirmación.                         |
| 2   | Hosting de producción: GitHub Pages o Cloudflare Pages | GitHub Pages (`/ERP`)                                                          | Pendiente. Ver nota A. Decidir antes del H7.                                              |
| 3   | Repositorio público o privado                          | Público (requisito de GitHub Pages gratis)                                     | Pendiente. Con GitHub Pro (~$4/mes) Pages funciona con repo privado.                      |
| 4   | Monto mensual del tren de aseo                         | Configurable en `conceptos_cobro` (H1) con valor provisional                   | Falta el dato.                                                                            |
| 5   | Monto de la cuota del patronato                        | Configurable en `conceptos_cobro` (H1) con valor provisional                   | Falta el dato.                                                                            |
| 6   | Día de vencimiento de los cargos                       | Configurable (provisional: día 10 de cada mes)                                 | Falta el dato.                                                                            |
| 7   | Número de casas y cómo se nombran (bloques o calles)   | Seed de prueba con formato `B-14`                                              | Falta el dato.                                                                            |
| 8   | Formato de los datos de la PC local                    | Plantilla CSV/Excel propia (H6)                                                | Falta una muestra del archivo actual.                                                     |
| 9   | Cuentas bancarias del patronato para transferencias    | Texto configurable                                                             | Falta el dato.                                                                            |
| 10  | Cantidad de garitas y dispositivos                     | Registro libre en `dispositivos_garita`                                        | Falta el dato.                                                                            |
| 11  | Proveedor de correo para invitaciones (SMTP)           | Correo local de Supabase en desarrollo                                         | Pendiente. El correo incluido en Supabase solo sirve para pruebas. Opción gratis: Resend. |
| 12  | Invitaciones por teléfono (SMS)                        | Solo correo en la Fase 1                                                       | Pendiente. Los SMS tienen costo por mensaje.                                              |

## Nota A: GitHub Pages frente a Cloudflare Pages

La app se construye como sitio estático, así que funciona igual en los dos.

- **GitHub Pages:** gratis con el repo público. Sus términos dicen que no es para
  sitios dedicados a facilitar transacciones comerciales; una app de cobros de
  colonia queda en zona gris. No permite configurar cabeceras HTTP de seguridad
  (por ejemplo `Content-Security-Policy` o `Strict-Transport-Security` propias),
  y el escaneo DAST del H7 lo va a señalar.
- **Cloudflare Pages:** gratis, permite uso comercial y permite cabeceras de
  seguridad con un archivo `_headers`.
