"use client";

import { useState } from "react";
import { EncabezadoApp } from "@/componentes/acceso/EncabezadoApp";
import { RutaProtegida } from "@/componentes/acceso/RutaProtegida";
import { FormularioInvitacion } from "@/componentes/admin/FormularioInvitacion";
import { ListaPersonas } from "@/componentes/admin/ListaPersonas";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export default function InicioAdministracion() {
  const [version, setVersion] = useState(0);
  return (
    <RutaProtegida rol="administrador">
      <div className="min-h-dvh">
        <EncabezadoApp rol="administrador" />
        <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6">
          <EncabezadoPagina
            titulo="Personas y accesos"
            descripcion="Invita a residentes, guardias, administración y Junta Directiva."
          />
          <FormularioInvitacion alInvitar={() => setVersion((v) => v + 1)} />
          <ListaPersonas version={version} />
        </main>
      </div>
    </RutaProtegida>
  );
}
