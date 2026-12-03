"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoSeleccion } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { urlCompleta } from "@/lib/acceso/sesion";
import { MENSAJE_GENERAL } from "@/lib/acceso/mensajes";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import {
  validarInvitacion,
  type CampoInvitacion,
  type Rol,
} from "../../../supabase/functions/_compartido/invitacion";

const OPCIONES_ROL: { valor: Rol; texto: string }[] = [
  { valor: "residente", texto: "Residente" },
  { valor: "guardia", texto: "Guardia de garita" },
  { valor: "administrador", texto: "Administración" },
  { valor: "junta", texto: "Junta Directiva" },
];

interface Casa {
  id: string;
  codigo: string;
}

type Resultado = { tipo: "exito" | "peligro"; texto: string } | null;

/** La administración invita a una persona y le asigna su rol (y su casa). */
export function FormularioInvitacion({ alInvitar }: { alInvitar: () => void }) {
  const [casas, setCasas] = useState<Casa[]>([]);
  const [nombreCompleto, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [rol, setRol] = useState<Rol>("residente");
  const [cargoJunta, setCargo] = useState("");
  const [casaId, setCasaId] = useState("");
  const [tipoResidencia, setTipo] = useState("propietario");
  const [esContactoPrincipal, setContacto] = useState(false);
  const [errores, setErrores] = useState<Partial<Record<CampoInvitacion, string>>>({});
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(null);

  useEffect(() => {
    void obtenerClienteSupabase()
      .from("casas")
      .select("id, codigo")
      .order("codigo")
      .then(({ data }) => setCasas(data ?? []));
  }, []);

  async function invitar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setResultado(null);
    const datos = {
      correo,
      nombreCompleto,
      rol,
      cargoJunta: rol === "junta" ? cargoJunta : null,
      casaId: rol === "residente" ? casaId : null,
      tipoResidencia: rol === "residente" ? tipoResidencia : null,
      esContactoPrincipal: rol === "residente" && esContactoPrincipal,
      urlRetorno: urlCompleta("/nueva-contrasena/"),
    };
    const validacion = validarInvitacion(datos);
    if (!validacion.valida) {
      setErrores(validacion.errores);
      return;
    }
    setErrores({});
    setEnviando(true);

    const { data, error } = await obtenerClienteSupabase().functions.invoke<{
      correoEnviado: boolean;
    }>("invitar-usuario", { body: validacion.invitacion });
    setEnviando(false);

    if (error) {
      let texto = MENSAJE_GENERAL;
      const respuesta = (error as { context?: unknown }).context;
      if (respuesta instanceof Response) {
        const cuerpo = (await respuesta.json().catch(() => null)) as {
          error?: string;
          errores?: Partial<Record<CampoInvitacion, string>>;
        } | null;
        if (cuerpo?.error) texto = cuerpo.error;
        if (cuerpo?.errores) setErrores(cuerpo.errores);
      }
      setResultado({ tipo: "peligro", texto });
      return;
    }

    setResultado({
      tipo: "exito",
      texto: data?.correoEnviado
        ? `Invitación enviada a ${validacion.invitacion.correo}.`
        : `${validacion.invitacion.nombreCompleto} ya tenía cuenta: se le agregó el acceso.`,
    });
    setNombre("");
    setCorreo("");
    setContacto(false);
    alInvitar();
  }

  return (
    <Tarjeta
      titulo="Invitar a una persona"
      descripcion="Le llega un correo para crear su contraseña. Nadie puede registrarse por su cuenta."
    >
      <form onSubmit={invitar} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Campo
          etiqueta="Nombre completo"
          autoComplete="off"
          value={nombreCompleto}
          error={errores.nombreCompleto}
          onChange={(e) => setNombre(e.target.value)}
        />
        <Campo
          etiqueta="Correo"
          type="email"
          inputMode="email"
          autoComplete="off"
          value={correo}
          error={errores.correo}
          onChange={(e) => setCorreo(e.target.value)}
        />
        <CampoSeleccion
          etiqueta="Rol"
          value={rol}
          error={errores.rol}
          onChange={(e) => setRol(e.target.value as Rol)}
        >
          {OPCIONES_ROL.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.texto}
            </option>
          ))}
        </CampoSeleccion>

        {rol === "junta" && (
          <CampoSeleccion
            etiqueta="Cargo en la Junta"
            value={cargoJunta}
            error={errores.cargoJunta}
            onChange={(e) => setCargo(e.target.value)}
          >
            <option value="">Elige un cargo</option>
            <option value="presidente">Presidencia</option>
            <option value="secretario">Secretaría</option>
            <option value="tesorero">Tesorería</option>
          </CampoSeleccion>
        )}

        {rol === "residente" && (
          <>
            <CampoSeleccion
              etiqueta="Casa"
              value={casaId}
              error={errores.casaId}
              onChange={(e) => setCasaId(e.target.value)}
            >
              <option value="">Elige la casa</option>
              {casas.map((casa) => (
                <option key={casa.id} value={casa.id}>
                  {casa.codigo}
                </option>
              ))}
            </CampoSeleccion>
            <CampoSeleccion
              etiqueta="Vive en la casa como"
              value={tipoResidencia}
              error={errores.tipoResidencia}
              onChange={(e) => setTipo(e.target.value)}
            >
              <option value="propietario">Propietario</option>
              <option value="inquilino">Inquilino</option>
            </CampoSeleccion>
            <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
              <input
                type="checkbox"
                className="size-5 accent-primario"
                checked={esContactoPrincipal}
                onChange={(e) => setContacto(e.target.checked)}
              />
              Es el contacto principal de la casa (el que ve la garita)
            </label>
          </>
        )}

        {resultado && (
          <Aviso tipo={resultado.tipo} anunciar className="sm:col-span-2">
            {resultado.texto}
          </Aviso>
        )}
        <div className="sm:col-span-2">
          <Boton type="submit" disabled={enviando}>
            {enviando ? "Enviando invitación…" : "Enviar invitación"}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}
