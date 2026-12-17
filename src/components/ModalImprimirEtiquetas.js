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
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Etiquetas a imprimir ({productos.length})</DialogTitle>
        </DialogHeader>

        <div id="etiquetas-imprimir" className="flex flex-wrap gap-3 justify-center py-2">
          {productos.map((p) => (
            <EtiquetaCodigoBarras key={p.id} producto={p} />
          ))}
        </div>

        <Button onClick={imprimir} className="w-full">
          Imprimir
        </Button>
      </DialogContent>
    </Dialog>
  )
}
