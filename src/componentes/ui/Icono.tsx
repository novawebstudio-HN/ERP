import {
  Banknote,
  ChevronRight,
  CircleCheck,
  CreditCard,
  FileSpreadsheet,
  House,
  Inbox,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Percent,
  ScanLine,
  ScrollText,
  Search,
  Share2,
  ShieldCheck,
  SquarePen,
  TriangleAlert,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Íconos de la app (Lucide, trazo de línea uniforme). Siempre decorativos: el
 * texto va al lado. Se usan por nombre en español para no depender de la
 * librería en el resto del código.
 */
const iconos = {
  inicio: House,
  pagos: CreditCard,
  visitas: UserPlus,
  escanear: ScanLine,
  buscar: Search,
  lista: ListChecks,
  registrar: SquarePen,
  panel: LayoutDashboard,
  bandeja: Inbox,
  salir: LogOut,
  compartir: Share2,
  verificado: CircleCheck,
  alerta: TriangleAlert,
  personas: Users,
  siguiente: ChevronRight,
  efectivo: Banknote,
  descuentos: Percent,
  reportes: FileSpreadsheet,
  bitacora: ScrollText,
  seguridad: ShieldCheck,
  clave: KeyRound,
} satisfies Record<string, LucideIcon>;

export type NombreIcono = keyof typeof iconos;

export function Icono({
  nombre,
  className = "size-6",
}: {
  nombre: NombreIcono;
  className?: string;
}) {
  const Componente = iconos[nombre];
  return <Componente aria-hidden="true" strokeWidth={1.75} className={className} />;
}
