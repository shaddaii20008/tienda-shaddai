import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "file:text-foreground placeholder:text-neutral-400 selection:bg-primary selection:text-primary-foreground border-neutral-200 flex h-11 w-full min-w-0 rounded-xl border bg-transparent px-3.5 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:border-primary-500 focus-visible:ring-primary-500/30 focus-visible:ring-2",
        "aria-invalid:ring-tertiary-500/20 aria-invalid:border-tertiary-500",
        className
      )}
      {...props}
    />
  )
}

export { Input }
