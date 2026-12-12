'use client'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import EtiquetaCodigoBarras from './EtiquetaCodigoBarras'

export default function ModalImprimirEtiquetas({ open, onOpenChange, productos }) {
  function imprimir() {
    window.print()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Etiquetas a imprimir ({productos.length})</DialogTitle>
        </DialogHeader>

        <div id="etiquetas-imprimir" className="flex flex-wrap gap-3 justify-center py-2">
          {productos.map((p) => (
            <EtiquetaCodigoBarras key={p.id} producto={p} />
          ))}
        </div>

        <Button onClick={imprimir} className="bg-neutral-900 hover:bg-neutral-800 w-full">
          Imprimir
        </Button>
      </DialogContent>
    </Dialog>
  )
}
