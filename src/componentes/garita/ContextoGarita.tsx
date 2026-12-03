"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useEnLinea } from "@/componentes/IndicadorConexion";
import { useAcceso } from "@/lib/acceso/sesion";
import {
  baseGarita,
  contarPendientes,
  sincronizar,
  ultimaSincronizacion,
  type BaseGarita,
  type ResultadoSincronizacion,
} from "@/lib/garita/almacen";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

interface EstadoGarita {
  bd: BaseGarita;
  guardiaId: string;
  enLinea: boolean;
  pendientes: number;
  ultima: Date | null;
  sincronizando: boolean;
  resultado: ResultadoSincronizacion | null;
  /** Cambia cada vez que cambia algo guardado en el celular (para recargar listas). */
  version: number;
  sincronizarAhora: () => Promise<void>;
  /** Avisar que se guardó algo (un evento nuevo). Intenta enviarlo si hay conexión. */
  avisarCambio: () => void;
}

const Contexto = createContext<EstadoGarita | null>(null);

/** Cada cuánto se sincroniza sola la garita cuando hay conexión. */
const INTERVALO_MS = 60_000;

/**
 * Estado compartido de la garita: datos del celular, eventos pendientes y la
 * sincronización automática (al abrir, al volver la conexión y cada minuto).
 */
export function ProveedorGarita({ children }: { children: ReactNode }) {
  const { usuarioId } = useAcceso();
  const enLinea = useEnLinea();
  const bd = baseGarita();
  const [pendientes, setPendientes] = useState(0);
  const [ultima, setUltima] = useState<Date | null>(null);
  const [sincronizando, setSincronizando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoSincronizacion | null>(null);
  const [version, setVersion] = useState(0);
  const enCurso = useRef(false);

  const refrescar = useCallback(async () => {
    const [cantidad, fecha] = await Promise.all([contarPendientes(bd), ultimaSincronizacion(bd)]);
    setPendientes(cantidad);
    setUltima(fecha);
    setVersion((v) => v + 1);
  }, [bd]);

  const sincronizarAhora = useCallback(async () => {
    if (enCurso.current || !navigator.onLine) {
      await refrescar();
      return;
    }
    enCurso.current = true;
    setSincronizando(true);
    try {
      setResultado(await sincronizar(bd, obtenerClienteSupabase(), usuarioId));
    } catch {
      setResultado({
        enviados: 0,
        pendientes: await contarPendientes(bd),
        deOtroGuardia: 0,
        error: "No se pudo sincronizar. Se reintentará solo.",
      });
    } finally {
      enCurso.current = false;
      setSincronizando(false);
      await refrescar();
    }
  }, [bd, usuarioId, refrescar]);

  const avisarCambio = useCallback(() => {
    void sincronizarAhora();
  }, [sincronizarAhora]);

  useEffect(() => {
    // Al abrir y cada vez que vuelve la conexión (fuera del render).
    const espera = window.setTimeout(() => void sincronizarAhora(), 0);
    return () => window.clearTimeout(espera);
  }, [enLinea, sincronizarAhora]);

  useEffect(() => {
    const intervalo = window.setInterval(() => void sincronizarAhora(), INTERVALO_MS);
    return () => window.clearInterval(intervalo);
  }, [sincronizarAhora]);

  return (
    <Contexto.Provider
      value={{
        bd,
        guardiaId: usuarioId,
        enLinea,
        pendientes,
        ultima,
        sincronizando,
        resultado,
        version,
        sincronizarAhora,
        avisarCambio,
      }}
    >
      {children}
    </Contexto.Provider>
  );
}

export function useGarita(): EstadoGarita {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useGarita solo se puede usar dentro de <ProveedorGarita>.");
  return valor;
}
