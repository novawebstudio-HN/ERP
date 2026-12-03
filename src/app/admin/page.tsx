"use client";

import { useState } from "react";
import { FormularioInvitacion } from "@/componentes/admin/FormularioInvitacion";
import { ListaPersonas } from "@/componentes/admin/ListaPersonas";
import { MarcoAdmin } from "@/componentes/admin/MarcoAdmin";
import { EncabezadoPagina } from "@/componentes/ui/EncabezadoPagina";

export default function InicioAdministracion() {
  const [version, setVersion] = useState(0);
  return (
    <MarcoAdmin>
      <EncabezadoPagina
        titulo="Personas y accesos"
        descripcion="Invita a residentes, guardias, administración y Junta Directiva."
      />
      <FormularioInvitacion alInvitar={() => setVersion((v) => v + 1)} />
      <ListaPersonas version={version} />
    </MarcoAdmin>
  );
}
