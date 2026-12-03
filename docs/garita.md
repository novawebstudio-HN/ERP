# Pases QR y garita sin conexión

Cómo funcionan los pases y por qué la garita sigue trabajando cuando se cae el
internet (CLAUDE.md, principio 5).

## Piezas

| Pieza                         | Dónde                                                    | Qué hace                                                                         |
| ----------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Pases y eventos               | `supabase/migrations/20261203001200_garita.sql`          | Reglas en la base: quién obtiene un pase, revisión de eventos, estado de garita. |
| Firma                         | `supabase/functions/firmar-pase` y `_compartido/pase.ts` | Firma el pase con Ed25519 (JWT compacto `EdDSA`).                                |
| Verificación                  | `src/lib/garita/pase.ts`                                 | Revisa la firma con `jose` y decide si la persona pasa.                          |
| Datos en el celular           | `src/lib/garita/almacen.ts`                              | IndexedDB (Dexie): eventos pendientes, revocados, usados, esperados, directorio. |
| Pantallas de la garita        | `src/app/garita/`                                        | Escanear, Esperados, Buscar y Registrar (visita sin pase).                       |
| Pantallas del residente       | `src/app/residente/visitas/`                             | Crear pase de visita, compartir por WhatsApp, revocar, pase personal.            |
| Página que abre la visita     | `src/app/pase/`                                          | Muestra el QR. El token va después del `#`: no llega a ningún servidor.          |
| Revisión de la administración | `src/app/admin/garita/`                                  | Movimientos marcados por el sistema y movimientos recientes.                     |

## El pase

Un JWT compacto firmado con **Ed25519** (`alg: EdDSA`, `kid` = primeros 8
caracteres de la clave pública). Reclamos cortos para que el QR sea pequeño:

| Reclamo     | Significado                          |
| ----------- | ------------------------------------ |
| `jti`       | Id del pase (`pases_acceso.id`)      |
| `cas`/`cod` | Id y código de la casa               |
| `tip`       | `r` residente, `v` visita            |
| `uu`        | `1` si es de un solo uso             |
| `nom`/`pla` | Nombre de la visita y placa          |
| `nbf`/`exp` | Desde y hasta cuándo vale (segundos) |

El pase **no** lleva montos ni teléfonos.

## Claves de firma

- La **clave privada** se guarda cifrada en **Supabase Vault** (secreto
  `pases_clave_firma`). Solo la lee la Edge Function `firmar-pase`, con la clave
  `service_role`, por medio de `public.claves_firma_pases()` (ningún usuario de
  la app tiene permiso). Nunca está en el repositorio ni en la app.
- La primera vez que alguien pide un pase, la función crea el par y lo guarda
  con `guardar_claves_firma_pases()`. Si dos llamadas llegan juntas, gana una y
  la otra recibe ese mismo par.
- Las **claves públicas** quedan en `configuracion.pases_claves_publicas`. La
  garita las guarda en el celular al sincronizar; sin ellas no valida
  (muestra «Conéctalo a internet una vez»).

### Cambiar la clave (si se sospecha que se filtró)

1. En el SQL Editor de Supabase: `delete from vault.secrets where name = 'pases_clave_firma';`
2. El siguiente pase que se pida crea un par nuevo y agrega su clave pública al
   inicio de `pases_claves_publicas`. Las anteriores siguen en la lista, así
   que los pases ya enviados siguen valiendo hasta que venzan.
3. Para que los pases viejos dejen de valer de inmediato, quita la clave vieja
   de `pases_claves_publicas` (y avisa a los residentes que generen pases nuevos).

## Validar en la garita

Siempre se valida **en el celular**, haya o no internet:

1. La firma, con las claves públicas guardadas.
2. Que no esté en la lista de **revocados**.
3. La vigencia (con 5 minutos de margen por relojes desfasados).
4. Si es de un solo uso, que no esté en **usados** (para entrar; la salida
   siempre se registra).

La pantalla muestra en grande **Puede pasar** o **No pasar** con el motivo.

## Sin conexión

- Cada entrada o salida se guarda primero en el celular como **pendiente** y se
  envía cuando hay internet: al abrir, al volver la conexión y cada minuto. La
  barra de arriba dice cuántos registros faltan por enviar.
- El envío usa el id que generó el celular: si se repite (por ejemplo, se cortó
  la conexión a la mitad), la base no lo duplica.
- Si el celular se recarga sin internet, la garita abre igual: el service
  worker guarda las pantallas y el último acceso del guardia queda en el
  celular (solo para el rol guardia).
- Un celular que usan varios guardias envía los registros de cada uno cuando esa
  persona vuelve a entrar (la base solo acepta eventos a nombre de quien envía).

## Usos duplicados y revisión

Al llegar cada evento, la base (trigger `revisar_evento`) marca
`requiere_revision` con su motivo cuando:

- un pase de **un solo uso** entra más de una vez (por ejemplo, dos celulares
  sin conexión lo aceptaron): se marcan **todas** sus entradas;
- se usó un pase **revocado** o **fuera de su vigencia**;
- la hora del celular estaba adelantada más de 10 minutos.

La administración los ve en **Garita → Por revisar** y los cierra con una nota
(`marcar_evento_revisado`), que queda en la bitácora.

## Lo que falta decidir

Ver `docs/decisiones-abiertas.md` (n.º 1, 10, 19 a 22).
