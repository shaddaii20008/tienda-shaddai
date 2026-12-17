import * as React from "react"
import { cn } from "@/lib/utils"

// Lista desplegable estándar (mismo aspecto que Input).
function Select({ className, children, ...props }) {
  return (
    <select
      data-slot="select"
      className={cn(
        "flex h-10 w-full min-w-0 rounded-control border border-neutral-200 bg-white/80 px-3.5 text-sm text-neutral-900 outline-none transition-[color,box-shadow] disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:border-neutral-400 focus-visible:bg-white focus-visible:ring-neutral-900/10 focus-visible:ring-[3px]",
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
}

export { Select }
