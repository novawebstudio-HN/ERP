"use client";

import { useState, type FormEvent } from "react";
import { Aviso } from "@/componentes/ui/Aviso";
import { Boton } from "@/componentes/ui/Boton";
import { Campo, CampoAreaTexto, CampoSeleccion } from "@/componentes/ui/Campo";
import { casasDemo } from "@/datos-demo";

export function FormularioSinAnuncio() {
  const [registro, setRegistro] = useState<{ casa: string; visitante: string } | null>(null);

  function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setRegistro({
      casa: String(datos.get("casa")),
      visitante: String(datos.get("visitante")).trim(),
    });
    evento.currentTarget.reset();
  }

  return (
    <form onSubmit={registrar} className="flex flex-col gap-4">
      <CampoSeleccion tema="oscuro" etiqueta="Casa que visita" name="casa" required defaultValue="">
        <option value="" disabled>
          Elija una casa
        </option>
        {casasDemo.map((casa) => (
          <option key={casa.codigo} value={casa.codigo}>
            {casa.codigo} — {casa.contacto}
          </option>
        ))}
      </CampoSeleccion>
      <Campo
        tema="oscuro"
        etiqueta="Nombre del visitante"
        name="visitante"
        autoComplete="off"
        required
      />
      <Campo tema="oscuro" etiqueta="Placa (opcional)" name="placa" autoComplete="off" />
      <CampoSeleccion tema="oscuro" etiqueta="Motivo" name="motivo" defaultValue="visita">
        <option value="visita">Visita</option>
        <option value="entrega">Entrega a domicilio</option>
        <option value="servicio">Servicio técnico</option>
        <option value="otro">Otro</option>
      </CampoSeleccion>
      <CampoAreaTexto tema="oscuro" etiqueta="Nota (opcional)" name="nota" />
      <Boton type="submit" variante="acento" tamano="grande" anchoCompleto>
        Registrar entrada
      </Boton>
      {registro && (
        <Aviso tipo="exito" titulo="Visita registrada (demostración)" anunciar>
          {registro.visitante} entró sin anuncio a la casa {registro.casa}. Queda en la bitácora de
          la garita.
        </Aviso>
      )}
    </form>
  );
}
