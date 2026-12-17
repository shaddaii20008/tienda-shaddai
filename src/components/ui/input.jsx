import * as React from "react"
import { cn } from "@/lib/utils"

// Campo de texto estándar: 40px de alto, borde fino, esquinas de control.
function Input({ className, type, ...props }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "file:text-foreground placeholder:text-neutral-400 selection:bg-neutral-900 selection:text-white border-neutral-200 flex h-10 w-full min-w-0 rounded-control border bg-white/80 px-3.5 py-2 text-sm transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:border-neutral-400 focus-visible:bg-white focus-visible:ring-neutral-900/10 focus-visible:ring-[3px]",
        "aria-invalid:ring-tertiary-500/20 aria-invalid:border-tertiary-500",
        className
      )}
      {...props}
    />
  )
}

export { Input }
