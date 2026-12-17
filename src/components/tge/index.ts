/**
 * TGE UI dentro de SAC Condomia (fase 3).
 *
 * Copia de los componentes de TGEConsulting/TGE-UI (commit f3c9040) con el mismo nombre, uso y aspecto,
 * pero sin las librerías que trae TGE UI (Radix, class-variance-authority, clsx, tailwind-merge, sonner y
 * TanStack Table), porque Condomia no las tiene instaladas:
 *   - Dialog, Sheet y CommandPalette usan el <dialog> del navegador en lugar de Radix.
 *   - Toast es un aviso propio en lugar de sonner (mismo uso: toast.success / toast.error).
 *   - buttonVariants es una función simple; Button no tiene asChild (para un enlace: className={buttonVariants()}).
 *   - cn solo une clases: no quita duplicados.
 * No se copiaron AppShell ni DataTable: Condomia ya tiene su estructura (menú agrupado, barra inferior,
 * cajón) y su tabla (Tabla en admin/ui.tsx: orden por columna en la dirección y cajas en el celular).
 * Cuando se instalen las librerías de TGE UI, estos archivos se pueden cambiar por el paquete @tge/ui.
 */
export { cn } from "./cn";
export { Button, buttonVariants, type ButtonProps } from "./button";
export { Field, Input, Textarea, Select, type FieldProps } from "./field";
export { Dialog, DialogTrigger, DialogClose, DialogContent, Sheet, SheetTrigger, SheetContent } from "./dialog";
export { Toaster, toast } from "./toast";
export { StatusBadge, type Estado } from "./status-badge";
export { Skeleton, LoadingState, EmptyState, ErrorState } from "./estados";
export { BentoGrid, KpiTile } from "./kpi";
export { StatusTimeline, type Paso } from "./timeline";
export { CommandPalette, type Comando } from "./command-palette";
export { ThemeToggle } from "./theme-toggle";
