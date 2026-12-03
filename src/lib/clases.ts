/** Une clases de CSS ignorando las vacías: unirClases("a", falso && "b", "c") → "a c". */
export function unirClases(...clases: Array<string | false | null | undefined>): string {
  return clases.filter(Boolean).join(" ");
}
