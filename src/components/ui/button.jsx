import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority"
import { cn } from "@/lib/utils"

/*
  BOTONES (una sola regla para todo el sistema — estilo Aura Glass)
  Todos usan la misma letra (Space Grotesk seminegrita, la del botón "Cobrar").
  - default      PRIMARIO: negro. La acción principal de la ventana o pantalla (Guardar, Cobrar, Nuevo). Solo uno por vista.
  - confirm      igual que el primario (se conserva el nombre para no tocar las pantallas): Confirmar venta, Cobrar, Guardar cambios
  - success      verde: cerrar y enviar (Enviar todo y cerrar)
  - accent       DESTACADO: vidrio blanco con borde (Agregar al ticket, acciones de impulso)
  - outline      SECUNDARIO: vidrio blanco (Cancelar, Editar, Exportar, Filtros)
  - ghost        TERCIARIO: solo texto
  - danger       PELIGRO SUAVE: rosa claro (Eliminar en listas y paneles)
  - destructive  PELIGRO FUERTE: granate sólido, solo en la pregunta de confirmación final
  Alturas: sm 32px / default 40px / lg 48px (cobrar, acciones grandes).
*/
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[16px] font-display text-sm font-semibold tracking-tight transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/30 active:translate-y-px",
  {
    variants: {
      variant: {
        default: "bg-neutral-900 text-white hover:bg-neutral-700",
        confirm: "bg-neutral-900 text-white hover:bg-neutral-700",
        success: "bg-success-500 text-white hover:bg-success-600",
        accent:
          "bg-white/80 text-neutral-900 border border-white hover:bg-white shadow-[0_1px_0_rgb(255_255_255)_inset]",
        outline:
          "bg-white/70 text-neutral-800 border border-white/90 hover:bg-white",
        secondary: "bg-white/50 text-neutral-700 border border-white/70 hover:bg-white/80",
        ghost: "text-neutral-600 hover:bg-white/70 hover:text-neutral-900",
        danger:
          "bg-tertiary-100/80 text-tertiary-600 border border-white/80 hover:bg-tertiary-200/70",
        destructive: "bg-tertiary-500 text-white hover:bg-tertiary-600",
        link: "text-neutral-900 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5",
        sm: "h-8 px-3.5 text-xs",
        lg: "h-12 px-6 text-base",
        icon: "h-10 w-10 px-0",
        "icon-sm": "h-8 w-8 px-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({ className, variant, size, asChild = false, ...props }) {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
