/** Texto simplificado para buscar sin importar mayúsculas, tildes, espacios ni guiones. */
export function simplificar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s-]+/g, "");
}

/** ¿Alguno de los textos contiene la consulta (ya simplificada)? */
export function coincide(consulta: string, ...textos: (string | null | undefined)[]): boolean {
  if (!consulta) return true;
  return textos.some((texto) => simplificar(texto ?? "").includes(consulta));
}
