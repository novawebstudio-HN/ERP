export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      asignaciones_pago: {
        Row: {
          cargo_id: string;
          creado_en: string;
          id: string;
          monto_centavos: number;
          pago_id: string;
        };
        ComputedFields: never;
        Insert: {
          cargo_id: string;
          creado_en?: string;
          id?: string;
          monto_centavos: number;
          pago_id: string;
        };
        Update: {
          cargo_id?: string;
          creado_en?: string;
          id?: string;
          monto_centavos?: number;
          pago_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "asignaciones_pago_cargo_id_fkey";
            columns: ["cargo_id"];
            isOneToOne: false;
            referencedRelation: "cargos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "asignaciones_pago_cargo_id_fkey";
            columns: ["cargo_id"];
            isOneToOne: false;
            referencedRelation: "saldos_cargos";
            referencedColumns: ["cargo_id"];
          },
          {
            foreignKeyName: "asignaciones_pago_pago_id_fkey";
            columns: ["pago_id"];
            isOneToOne: false;
            referencedRelation: "pagos";
            referencedColumns: ["id"];
          },
        ];
      };
      bitacora_auditoria: {
        Row: {
          accion: string;
          actor_id: string | null;
          antes: Json | null;
          creado_en: string;
          despues: Json | null;
          entidad: string;
          entidad_id: string | null;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          accion: string;
          actor_id?: string | null;
          antes?: Json | null;
          creado_en?: string;
          despues?: Json | null;
          entidad: string;
          entidad_id?: string | null;
          id?: never;
        };
        Update: {
          accion?: string;
          actor_id?: string | null;
          antes?: Json | null;
          creado_en?: string;
          despues?: Json | null;
          entidad?: string;
          entidad_id?: string | null;
          id?: never;
        };
        Relationships: [];
      };
      cargos: {
        Row: {
          actualizado_en: string;
          casa_id: string;
          concepto_id: string;
          creado_en: string;
          estado: Database["public"]["Enums"]["estado_cargo"];
          fecha_vencimiento: string;
          id: string;
          monto_centavos: number;
          motivo_anulacion: string | null;
          periodo: string;
        };
        ComputedFields: never;
        Insert: {
          actualizado_en?: string;
          casa_id: string;
          concepto_id: string;
          creado_en?: string;
          estado?: Database["public"]["Enums"]["estado_cargo"];
          fecha_vencimiento: string;
          id?: string;
          monto_centavos: number;
          motivo_anulacion?: string | null;
          periodo: string;
        };
        Update: {
          actualizado_en?: string;
          casa_id?: string;
          concepto_id?: string;
          creado_en?: string;
          estado?: Database["public"]["Enums"]["estado_cargo"];
          fecha_vencimiento?: string;
          id?: string;
          monto_centavos?: number;
          motivo_anulacion?: string | null;
          periodo?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cargos_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "casas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cargos_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "estado_cuenta_casas";
            referencedColumns: ["casa_id"];
          },
          {
            foreignKeyName: "cargos_concepto_id_fkey";
            columns: ["concepto_id"];
            isOneToOne: false;
            referencedRelation: "conceptos_cobro";
            referencedColumns: ["id"];
          },
        ];
      };
      casas: {
        Row: {
          actualizado_en: string;
          bloque: string | null;
          codigo: string;
          creado_en: string;
          estado: Database["public"]["Enums"]["estado_casa"];
          id: string;
          nota_direccion: string | null;
        };
        ComputedFields: never;
        Insert: {
          actualizado_en?: string;
          bloque?: string | null;
          codigo: string;
          creado_en?: string;
          estado?: Database["public"]["Enums"]["estado_casa"];
          id?: string;
          nota_direccion?: string | null;
        };
        Update: {
          actualizado_en?: string;
          bloque?: string | null;
          codigo?: string;
          creado_en?: string;
          estado?: Database["public"]["Enums"]["estado_casa"];
          id?: string;
          nota_direccion?: string | null;
        };
        Relationships: [];
      };
      cierres_mes: {
        Row: {
          cerrado_en: string;
          cerrado_por: string;
          id: string;
          periodo: string;
          resumen: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          cerrado_en?: string;
          cerrado_por: string;
          id?: string;
          periodo: string;
          resumen: NonNullable<Json>;
        };
        Update: {
          cerrado_en?: string;
          cerrado_por?: string;
          id?: string;
          periodo?: string;
          resumen?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "cierres_mes_cerrado_por_fkey";
            columns: ["cerrado_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      conceptos_cobro: {
        Row: {
          activo: boolean;
          actualizado_en: string;
          codigo: string;
          creado_en: string;
          id: string;
          monto_predeterminado_centavos: number;
          nombre: string;
        };
        ComputedFields: never;
        Insert: {
          activo?: boolean;
          actualizado_en?: string;
          codigo: string;
          creado_en?: string;
          id?: string;
          monto_predeterminado_centavos: number;
          nombre: string;
        };
        Update: {
          activo?: boolean;
          actualizado_en?: string;
          codigo?: string;
          creado_en?: string;
          id?: string;
          monto_predeterminado_centavos?: number;
          nombre?: string;
        };
        Relationships: [];
      };
      conciliaciones: {
        Row: {
          actualizado_en: string;
          deshecha_en: string | null;
          deshecha_por: string | null;
          hecha_en: string;
          hecha_por: string | null;
          id: string;
          motivo_deshacer: string | null;
          movimiento_id: string;
          pago_id: string;
          tipo: string;
        };
        ComputedFields: never;
        Insert: {
          actualizado_en?: string;
          deshecha_en?: string | null;
          deshecha_por?: string | null;
          hecha_en?: string;
          hecha_por?: string | null;
          id?: string;
          motivo_deshacer?: string | null;
          movimiento_id: string;
          pago_id: string;
          tipo: string;
        };
        Update: {
          actualizado_en?: string;
          deshecha_en?: string | null;
          deshecha_por?: string | null;
          hecha_en?: string;
          hecha_por?: string | null;
          id?: string;
          motivo_deshacer?: string | null;
          movimiento_id?: string;
          pago_id?: string;
          tipo?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conciliaciones_deshecha_por_fkey";
            columns: ["deshecha_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conciliaciones_hecha_por_fkey";
            columns: ["hecha_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conciliaciones_movimiento_id_fkey";
            columns: ["movimiento_id"];
            isOneToOne: false;
            referencedRelation: "movimientos_bancarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conciliaciones_pago_id_fkey";
            columns: ["pago_id"];
            isOneToOne: false;
            referencedRelation: "pagos";
            referencedColumns: ["id"];
          },
        ];
      };
      configuracion: {
        Row: {
          actualizado_en: string;
          actualizado_por: string | null;
          clave: string;
          descripcion: string;
          valor: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          actualizado_en?: string;
          actualizado_por?: string | null;
          clave: string;
          descripcion: string;
          valor: NonNullable<Json>;
        };
        Update: {
          actualizado_en?: string;
          actualizado_por?: string | null;
          clave?: string;
          descripcion?: string;
          valor?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "configuracion_actualizado_por_fkey";
            columns: ["actualizado_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      descuentos_aplicados: {
        Row: {
          cargo_id: string;
          creado_en: string;
          id: string;
          monto_centavos: number;
          regla_id: string;
        };
        ComputedFields: never;
        Insert: {
          cargo_id: string;
          creado_en?: string;
          id?: string;
          monto_centavos: number;
          regla_id: string;
        };
        Update: {
          cargo_id?: string;
          creado_en?: string;
          id?: string;
          monto_centavos?: number;
          regla_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "descuentos_aplicados_cargo_id_fkey";
            columns: ["cargo_id"];
            isOneToOne: false;
            referencedRelation: "cargos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "descuentos_aplicados_cargo_id_fkey";
            columns: ["cargo_id"];
            isOneToOne: false;
            referencedRelation: "saldos_cargos";
            referencedColumns: ["cargo_id"];
          },
          {
            foreignKeyName: "descuentos_aplicados_regla_id_fkey";
            columns: ["regla_id"];
            isOneToOne: false;
            referencedRelation: "reglas_descuento";
            referencedColumns: ["id"];
          },
        ];
      };
      dispositivos_garita: {
        Row: {
          activo: boolean;
          actualizado_en: string;
          creado_en: string;
          id: string;
          nombre: string;
          registrado_por: string | null;
          ultima_sincronizacion_en: string | null;
        };
        ComputedFields: never;
        Insert: {
          activo?: boolean;
          actualizado_en?: string;
          creado_en?: string;
          id?: string;
          nombre: string;
          registrado_por?: string | null;
          ultima_sincronizacion_en?: string | null;
        };
        Update: {
          activo?: boolean;
          actualizado_en?: string;
          creado_en?: string;
          id?: string;
          nombre?: string;
          registrado_por?: string | null;
          ultima_sincronizacion_en?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "dispositivos_garita_registrado_por_fkey";
            columns: ["registrado_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      eventos_acceso: {
        Row: {
          casa_id: string;
          creado_en: string;
          direccion: Database["public"]["Enums"]["direccion_acceso"];
          dispositivo_id: string | null;
          guardia_id: string;
          id: string;
          motivo_revision: string | null;
          nota: string | null;
          nota_revision: string | null;
          ocurrido_en: string;
          pase_id: string | null;
          requiere_revision: boolean;
          revisado_en: string | null;
          revisado_por: string | null;
          sin_conexion: boolean;
          sincronizado_en: string;
        };
        ComputedFields: never;
        Insert: {
          casa_id: string;
          creado_en?: string;
          direccion: Database["public"]["Enums"]["direccion_acceso"];
          dispositivo_id?: string | null;
          guardia_id: string;
          id?: string;
          motivo_revision?: string | null;
          nota?: string | null;
          nota_revision?: string | null;
          ocurrido_en: string;
          pase_id?: string | null;
          requiere_revision?: boolean;
          revisado_en?: string | null;
          revisado_por?: string | null;
          sin_conexion?: boolean;
          sincronizado_en?: string;
        };
        Update: {
          casa_id?: string;
          creado_en?: string;
          direccion?: Database["public"]["Enums"]["direccion_acceso"];
          dispositivo_id?: string | null;
          guardia_id?: string;
          id?: string;
          motivo_revision?: string | null;
          nota?: string | null;
          nota_revision?: string | null;
          ocurrido_en?: string;
          pase_id?: string | null;
          requiere_revision?: boolean;
          revisado_en?: string | null;
          revisado_por?: string | null;
          sin_conexion?: boolean;
          sincronizado_en?: string;
        };
        Relationships: [
          {
            foreignKeyName: "eventos_acceso_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "casas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "eventos_acceso_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "estado_cuenta_casas";
            referencedColumns: ["casa_id"];
          },
          {
            foreignKeyName: "eventos_acceso_dispositivo_id_fkey";
            columns: ["dispositivo_id"];
            isOneToOne: false;
            referencedRelation: "dispositivos_garita";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "eventos_acceso_guardia_id_fkey";
            columns: ["guardia_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "eventos_acceso_pase_id_fkey";
            columns: ["pase_id"];
            isOneToOne: false;
            referencedRelation: "pases_acceso";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "eventos_acceso_revisado_por_fkey";
            columns: ["revisado_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      extractos_bancarios: {
        Row: {
          banco: string;
          cuenta_ultimos4: string | null;
          fecha_desde: string | null;
          fecha_hasta: string | null;
          hash_archivo: string;
          id: string;
          importado_en: string;
          importado_por: string | null;
          movimientos_en_archivo: number;
          movimientos_nuevos: number;
          nombre_archivo: string;
          saldo_final_centavos: number | null;
          saldo_inicial_centavos: number | null;
        };
        ComputedFields: never;
        Insert: {
          banco?: string;
          cuenta_ultimos4?: string | null;
          fecha_desde?: string | null;
          fecha_hasta?: string | null;
          hash_archivo: string;
          id?: string;
          importado_en?: string;
          importado_por?: string | null;
          movimientos_en_archivo?: number;
          movimientos_nuevos?: number;
          nombre_archivo: string;
          saldo_final_centavos?: number | null;
          saldo_inicial_centavos?: number | null;
        };
        Update: {
          banco?: string;
          cuenta_ultimos4?: string | null;
          fecha_desde?: string | null;
          fecha_hasta?: string | null;
          hash_archivo?: string;
          id?: string;
          importado_en?: string;
          importado_por?: string | null;
          movimientos_en_archivo?: number;
          movimientos_nuevos?: number;
          nombre_archivo?: string;
          saldo_final_centavos?: number | null;
          saldo_inicial_centavos?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "extractos_bancarios_importado_por_fkey";
            columns: ["importado_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      firmas_descuento: {
        Row: {
          cargo_junta: Database["public"]["Enums"]["cargo_junta"];
          comentario: string | null;
          decision: Database["public"]["Enums"]["decision_firma"];
          firmado_en: string;
          id: string;
          perfil_id: string;
          regla_id: string;
        };
        ComputedFields: never;
        Insert: {
          cargo_junta: Database["public"]["Enums"]["cargo_junta"];
          comentario?: string | null;
          decision: Database["public"]["Enums"]["decision_firma"];
          firmado_en?: string;
          id?: string;
          perfil_id: string;
          regla_id: string;
        };
        Update: {
          cargo_junta?: Database["public"]["Enums"]["cargo_junta"];
          comentario?: string | null;
          decision?: Database["public"]["Enums"]["decision_firma"];
          firmado_en?: string;
          id?: string;
          perfil_id?: string;
          regla_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "firmas_descuento_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "firmas_descuento_regla_id_fkey";
            columns: ["regla_id"];
            isOneToOne: false;
            referencedRelation: "reglas_descuento";
            referencedColumns: ["id"];
          },
        ];
      };
      movimientos_bancarios: {
        Row: {
          balance_centavos: number | null;
          codigo: string | null;
          creado_en: string;
          descripcion: string | null;
          extracto_id: string;
          fecha: string;
          hash: string;
          id: string;
          monto_centavos: number;
          orden: number | null;
          referencia: string | null;
        };
        ComputedFields: never;
        Insert: {
          balance_centavos?: number | null;
          codigo?: string | null;
          creado_en?: string;
          descripcion?: string | null;
          extracto_id: string;
          fecha: string;
          hash: string;
          id?: string;
          monto_centavos: number;
          orden?: number | null;
          referencia?: string | null;
        };
        Update: {
          balance_centavos?: number | null;
          codigo?: string | null;
          creado_en?: string;
          descripcion?: string | null;
          extracto_id?: string;
          fecha?: string;
          hash?: string;
          id?: string;
          monto_centavos?: number;
          orden?: number | null;
          referencia?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "movimientos_bancarios_extracto_id_fkey";
            columns: ["extracto_id"];
            isOneToOne: false;
            referencedRelation: "extractos_bancarios";
            referencedColumns: ["id"];
          },
        ];
      };
      pagos: {
        Row: {
          actualizado_en: string;
          casa_id: string;
          creado_en: string;
          enviado_en: string;
          enviado_por: string | null;
          estado: Database["public"]["Enums"]["estado_pago"];
          id: string;
          metodo: Database["public"]["Enums"]["metodo_pago"];
          monto_centavos: number;
          motivo_anulacion: string | null;
          motivo_rechazo: string | null;
          movimiento_bancario_id: string | null;
          referencia: string | null;
          referencia_banco: string | null;
          revisado_en: string | null;
          revisado_por: string | null;
          ruta_comprobante: string | null;
          verificado_banco_en: string | null;
        };
        ComputedFields: never;
        Insert: {
          actualizado_en?: string;
          casa_id: string;
          creado_en?: string;
          enviado_en?: string;
          enviado_por?: string | null;
          estado?: Database["public"]["Enums"]["estado_pago"];
          id?: string;
          metodo: Database["public"]["Enums"]["metodo_pago"];
          monto_centavos: number;
          motivo_anulacion?: string | null;
          motivo_rechazo?: string | null;
          movimiento_bancario_id?: string | null;
          referencia?: string | null;
          referencia_banco?: string | null;
          revisado_en?: string | null;
          revisado_por?: string | null;
          ruta_comprobante?: string | null;
          verificado_banco_en?: string | null;
        };
        Update: {
          actualizado_en?: string;
          casa_id?: string;
          creado_en?: string;
          enviado_en?: string;
          enviado_por?: string | null;
          estado?: Database["public"]["Enums"]["estado_pago"];
          id?: string;
          metodo?: Database["public"]["Enums"]["metodo_pago"];
          monto_centavos?: number;
          motivo_anulacion?: string | null;
          motivo_rechazo?: string | null;
          movimiento_bancario_id?: string | null;
          referencia?: string | null;
          referencia_banco?: string | null;
          revisado_en?: string | null;
          revisado_por?: string | null;
          ruta_comprobante?: string | null;
          verificado_banco_en?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pagos_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "casas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pagos_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "estado_cuenta_casas";
            referencedColumns: ["casa_id"];
          },
          {
            foreignKeyName: "pagos_enviado_por_fkey";
            columns: ["enviado_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pagos_movimiento_bancario_id_fkey";
            columns: ["movimiento_bancario_id"];
            isOneToOne: true;
            referencedRelation: "movimientos_bancarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pagos_revisado_por_fkey";
            columns: ["revisado_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pases_acceso: {
        Row: {
          casa_id: string;
          emitido_en: string;
          emitido_por: string | null;
          id: string;
          motivo_revocacion: string | null;
          nombre_visita: string | null;
          placa: string | null;
          revocado_en: string | null;
          tipo: Database["public"]["Enums"]["tipo_pase"];
          uso_unico: boolean;
          valido_desde: string;
          valido_hasta: string;
        };
        ComputedFields: never;
        Insert: {
          casa_id: string;
          emitido_en?: string;
          emitido_por?: string | null;
          id?: string;
          motivo_revocacion?: string | null;
          nombre_visita?: string | null;
          placa?: string | null;
          revocado_en?: string | null;
          tipo: Database["public"]["Enums"]["tipo_pase"];
          uso_unico?: boolean;
          valido_desde: string;
          valido_hasta: string;
        };
        Update: {
          casa_id?: string;
          emitido_en?: string;
          emitido_por?: string | null;
          id?: string;
          motivo_revocacion?: string | null;
          nombre_visita?: string | null;
          placa?: string | null;
          revocado_en?: string | null;
          tipo?: Database["public"]["Enums"]["tipo_pase"];
          uso_unico?: boolean;
          valido_desde?: string;
          valido_hasta?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pases_acceso_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "casas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pases_acceso_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "estado_cuenta_casas";
            referencedColumns: ["casa_id"];
          },
          {
            foreignKeyName: "pases_acceso_emitido_por_fkey";
            columns: ["emitido_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      perfiles: {
        Row: {
          actualizado_en: string;
          correo: string | null;
          creado_en: string;
          id: string;
          nombre_completo: string;
          telefono: string | null;
        };
        ComputedFields: never;
        Insert: {
          actualizado_en?: string;
          correo?: string | null;
          creado_en?: string;
          id: string;
          nombre_completo?: string;
          telefono?: string | null;
        };
        Update: {
          actualizado_en?: string;
          correo?: string | null;
          creado_en?: string;
          id?: string;
          nombre_completo?: string;
          telefono?: string | null;
        };
        Relationships: [];
      };
      recibos_oficina: {
        Row: {
          emitido_en: string;
          emitido_por: string;
          id: string;
          numero_recibo: number;
          pago_id: string;
        };
        ComputedFields: never;
        Insert: {
          emitido_en?: string;
          emitido_por: string;
          id?: string;
          numero_recibo: number;
          pago_id: string;
        };
        Update: {
          emitido_en?: string;
          emitido_por?: string;
          id?: string;
          numero_recibo?: number;
          pago_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recibos_oficina_emitido_por_fkey";
            columns: ["emitido_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recibos_oficina_pago_id_fkey";
            columns: ["pago_id"];
            isOneToOne: true;
            referencedRelation: "pagos";
            referencedColumns: ["id"];
          },
        ];
      };
      reglas_descuento: {
        Row: {
          actualizado_en: string;
          alcance: Database["public"]["Enums"]["alcance_descuento"];
          concepto_id: string | null;
          creado_en: string;
          creado_por: string;
          descripcion: string | null;
          estado: Database["public"]["Enums"]["estado_regla_descuento"];
          id: string;
          monto_centavos: number | null;
          nombre: string;
          porcentaje: number | null;
          tipo: Database["public"]["Enums"]["tipo_descuento"];
          valido_desde: string;
          valido_hasta: string | null;
        };
        ComputedFields: never;
        Insert: {
          actualizado_en?: string;
          alcance: Database["public"]["Enums"]["alcance_descuento"];
          concepto_id?: string | null;
          creado_en?: string;
          creado_por: string;
          descripcion?: string | null;
          estado?: Database["public"]["Enums"]["estado_regla_descuento"];
          id?: string;
          monto_centavos?: number | null;
          nombre: string;
          porcentaje?: number | null;
          tipo: Database["public"]["Enums"]["tipo_descuento"];
          valido_desde: string;
          valido_hasta?: string | null;
        };
        Update: {
          actualizado_en?: string;
          alcance?: Database["public"]["Enums"]["alcance_descuento"];
          concepto_id?: string | null;
          creado_en?: string;
          creado_por?: string;
          descripcion?: string | null;
          estado?: Database["public"]["Enums"]["estado_regla_descuento"];
          id?: string;
          monto_centavos?: number | null;
          nombre?: string;
          porcentaje?: number | null;
          tipo?: Database["public"]["Enums"]["tipo_descuento"];
          valido_desde?: string;
          valido_hasta?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reglas_descuento_concepto_id_fkey";
            columns: ["concepto_id"];
            isOneToOne: false;
            referencedRelation: "conceptos_cobro";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reglas_descuento_creado_por_fkey";
            columns: ["creado_por"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reglas_descuento_casas: {
        Row: {
          casa_id: string;
          creado_en: string;
          regla_id: string;
        };
        ComputedFields: never;
        Insert: {
          casa_id: string;
          creado_en?: string;
          regla_id: string;
        };
        Update: {
          casa_id?: string;
          creado_en?: string;
          regla_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reglas_descuento_casas_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "casas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reglas_descuento_casas_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "estado_cuenta_casas";
            referencedColumns: ["casa_id"];
          },
          {
            foreignKeyName: "reglas_descuento_casas_regla_id_fkey";
            columns: ["regla_id"];
            isOneToOne: false;
            referencedRelation: "reglas_descuento";
            referencedColumns: ["id"];
          },
        ];
      };
      residencias: {
        Row: {
          actualizado_en: string;
          casa_id: string;
          creado_en: string;
          es_contacto_principal: boolean;
          fecha_fin: string | null;
          fecha_inicio: string;
          id: string;
          perfil_id: string;
          tipo: Database["public"]["Enums"]["tipo_residencia"];
        };
        ComputedFields: never;
        Insert: {
          actualizado_en?: string;
          casa_id: string;
          creado_en?: string;
          es_contacto_principal?: boolean;
          fecha_fin?: string | null;
          fecha_inicio?: string;
          id?: string;
          perfil_id: string;
          tipo: Database["public"]["Enums"]["tipo_residencia"];
        };
        Update: {
          actualizado_en?: string;
          casa_id?: string;
          creado_en?: string;
          es_contacto_principal?: boolean;
          fecha_fin?: string | null;
          fecha_inicio?: string;
          id?: string;
          perfil_id?: string;
          tipo?: Database["public"]["Enums"]["tipo_residencia"];
        };
        Relationships: [
          {
            foreignKeyName: "residencias_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "casas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "residencias_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "estado_cuenta_casas";
            referencedColumns: ["casa_id"];
          },
          {
            foreignKeyName: "residencias_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      roles_usuario: {
        Row: {
          activo: boolean;
          actualizado_en: string;
          cargo_junta: Database["public"]["Enums"]["cargo_junta"] | null;
          creado_en: string;
          id: string;
          perfil_id: string;
          rol: Database["public"]["Enums"]["rol_usuario"];
        };
        ComputedFields: never;
        Insert: {
          activo?: boolean;
          actualizado_en?: string;
          cargo_junta?: Database["public"]["Enums"]["cargo_junta"] | null;
          creado_en?: string;
          id?: string;
          perfil_id: string;
          rol: Database["public"]["Enums"]["rol_usuario"];
        };
        Update: {
          activo?: boolean;
          actualizado_en?: string;
          cargo_junta?: Database["public"]["Enums"]["cargo_junta"] | null;
          creado_en?: string;
          id?: string;
          perfil_id?: string;
          rol?: Database["public"]["Enums"]["rol_usuario"];
        };
        Relationships: [
          {
            foreignKeyName: "roles_usuario_perfil_id_fkey";
            columns: ["perfil_id"];
            isOneToOne: false;
            referencedRelation: "perfiles";
            referencedColumns: ["id"];
          },
        ];
      };
      vehiculos: {
        Row: {
          activo: boolean;
          actualizado_en: string;
          casa_id: string;
          creado_en: string;
          descripcion: string | null;
          id: string;
          placa: string;
        };
        ComputedFields: never;
        Insert: {
          activo?: boolean;
          actualizado_en?: string;
          casa_id: string;
          creado_en?: string;
          descripcion?: string | null;
          id?: string;
          placa: string;
        };
        Update: {
          activo?: boolean;
          actualizado_en?: string;
          casa_id?: string;
          creado_en?: string;
          descripcion?: string | null;
          id?: string;
          placa?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vehiculos_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "casas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vehiculos_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "estado_cuenta_casas";
            referencedColumns: ["casa_id"];
          },
        ];
      };
    };
    Views: {
      estado_cuenta_casas: {
        Row: {
          casa_id: string;
          codigo: string;
          en_mora: boolean | null;
          pendiente_centavos: number | null;
          saldo_a_favor_centavos: number | null;
          vencido_centavos: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      saldos_cargos: {
        Row: {
          aplicado_centavos: number | null;
          cargo_id: string;
          casa_id: string;
          concepto_id: string;
          descontado_centavos: number | null;
          estado: Database["public"]["Enums"]["estado_cargo"];
          fecha_vencimiento: string;
          monto_centavos: number;
          periodo: string;
          saldo_centavos: number | null;
          vencido: boolean | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "cargos_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "casas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cargos_casa_id_fkey";
            columns: ["casa_id"];
            isOneToOne: false;
            referencedRelation: "estado_cuenta_casas";
            referencedColumns: ["casa_id"];
          },
          {
            foreignKeyName: "cargos_concepto_id_fkey";
            columns: ["concepto_id"];
            isOneToOne: false;
            referencedRelation: "conceptos_cobro";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      anular_cargo: { Args: { p_cargo: string; p_motivo: string }; Returns: undefined };
      anular_pago: { Args: { p_motivo: string; p_pago: string }; Returns: undefined };
      aprobar_pago: { Args: { p_pago: string }; Returns: undefined };
      cerrar_mes: { Args: { p_periodo: string }; Returns: Json };
      claves_firma_pases: {
        Args: Record<PropertyKey, never>;
        Returns: {
          clave_privada: string;
          clave_publica: string;
        }[];
      };
      conciliar_pendientes: { Args: Record<PropertyKey, never>; Returns: number };
      datos_para_firmar_pase: {
        Args: { p_pase: string };
        Returns: {
          casa_id: string;
          codigo_casa: string;
          jti: string;
          nombre_visita: string;
          placa: string;
          tipo: Database["public"]["Enums"]["tipo_pase"];
          uso_unico: boolean;
          valido_desde: string;
          valido_hasta: string;
        }[];
      };
      deshacer_verificacion: { Args: { p_motivo: string; p_pago: string }; Returns: undefined };
      directorio_garita: {
        Args: Record<PropertyKey, never>;
        Returns: {
          bloque: string;
          casa_id: string;
          codigo: string;
          contacto_principal: string;
          estado: Database["public"]["Enums"]["estado_casa"];
          placas: string[];
        }[];
      };
      emitir_pase_residente: { Args: { p_casa?: string }; Returns: string };
      enviar_regla_a_firmas: { Args: { p_regla: string }; Returns: undefined };
      estado_garita: { Args: Record<PropertyKey, never>; Returns: Json };
      generar_cargos_del_mes: { Args: { p_periodo?: string }; Returns: number };
      guardar_claves_firma_pases: {
        Args: { p_privada: string; p_publica: string };
        Returns: {
          clave_privada: string;
          clave_publica: string;
        }[];
      };
      importar_extracto: {
        Args: {
          p_cuenta: string;
          p_hash_archivo: string;
          p_movimientos: Json;
          p_nombre_archivo: string;
          p_saldo_inicial_centavos: number;
        };
        Returns: Json;
      };
      marcar_evento_revisado: { Args: { p_evento: string; p_nota: string }; Returns: undefined };
      puede_administrar: { Args: Record<PropertyKey, never>; Returns: boolean };
      rechazar_pago: { Args: { p_motivo: string; p_pago: string }; Returns: undefined };
      registrar_efectivo: {
        Args: { p_casa: string; p_monto_centavos: number; p_nota?: string };
        Returns: {
          numero_recibo: number;
          pago_id: string;
        }[];
      };
      resumen_del_mes: { Args: { p_periodo: string }; Returns: Json };
      sugerencias_conciliacion: {
        Args: Record<PropertyKey, never>;
        Returns: {
          misma_referencia: boolean;
          movimiento_id: string;
          pago_id: string;
        }[];
      };
      vencer_reglas_descuento: { Args: Record<PropertyKey, never>; Returns: number };
      verificar_con_movimiento: {
        Args: { p_movimiento: string; p_pago: string };
        Returns: undefined;
      };
    };
    Enums: {
      alcance_descuento: "todas" | "concepto" | "casas";
      cargo_junta: "presidente" | "secretario" | "tesorero";
      decision_firma: "aprobar" | "rechazar";
      direccion_acceso: "entrada" | "salida";
      estado_cargo: "pendiente" | "parcial" | "pagado" | "anulado";
      estado_casa: "ocupada" | "desocupada";
      estado_pago: "en_revision" | "aprobado" | "rechazado" | "anulado";
      estado_regla_descuento: "borrador" | "firmas_pendientes" | "activa" | "rechazada" | "vencida";
      metodo_pago: "transferencia" | "efectivo_oficina" | "tarjeta";
      rol_usuario: "residente" | "guardia" | "administrador" | "junta";
      tipo_descuento: "porcentaje" | "monto_fijo";
      tipo_pase: "residente" | "visita";
      tipo_residencia: "propietario" | "inquilino";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      alcance_descuento: ["todas", "concepto", "casas"],
      cargo_junta: ["presidente", "secretario", "tesorero"],
      decision_firma: ["aprobar", "rechazar"],
      direccion_acceso: ["entrada", "salida"],
      estado_cargo: ["pendiente", "parcial", "pagado", "anulado"],
      estado_casa: ["ocupada", "desocupada"],
      estado_pago: ["en_revision", "aprobado", "rechazado", "anulado"],
      estado_regla_descuento: ["borrador", "firmas_pendientes", "activa", "rechazada", "vencida"],
      metodo_pago: ["transferencia", "efectivo_oficina", "tarjeta"],
      rol_usuario: ["residente", "guardia", "administrador", "junta"],
      tipo_descuento: ["porcentaje", "monto_fijo"],
      tipo_pase: ["residente", "visita"],
      tipo_residencia: ["propietario", "inquilino"],
    },
  },
} as const;
