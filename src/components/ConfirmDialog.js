'use client'

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { AlertTriangle, HelpCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

// Pregunta de confirmación única para TODO el sistema (reemplaza el cuadro feo del navegador).
// Uso:  const confirmar = useConfirmar()
//       if (!(await confirmar({ titulo: '¿Eliminar producto?', mensaje: '...', textoConfirmar: 'Eliminar', peligro: true }))) return
const ConfirmContext = createContext(null)

export function useConfirmar() {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirmar debe usarse dentro de <ConfirmProvider>')
  return ctx
}

// Cuando solo se pasa un texto: la primera frase es el título, lo demás es el detalle.
// Si el texto habla de eliminar, quitar, vaciar o anular, la pregunta se muestra en rojo.
function interpretarTexto(texto) {
  const limpio = String(texto).trim()
  const corte = limpio.search(/[?.]\s+(?=\S)/)
  const titulo = corte >= 0 ? limpio.slice(0, corte + 1) : limpio
  const mensaje = corte >= 0 ? limpio.slice(corte + 1).trim() : ''
  const peligro = /elimin|quitar|vaciar|papelera|para siempre|anul/i.test(limpio)
  let textoConfirmar = 'Continuar'
  if (/elimin/i.test(titulo)) textoConfirmar = 'Eliminar'
  else if (/quitar/i.test(titulo)) textoConfirmar = 'Quitar'
  else if (/vaciar/i.test(titulo)) textoConfirmar = 'Vaciar'
  else if (/papelera/i.test(titulo)) textoConfirmar = 'Enviar a papelera'
  else if (/anul/i.test(titulo)) textoConfirmar = 'Anular'
  return { titulo, mensaje, peligro, textoConfirmar }
}

export function ConfirmProvider({ children }) {
  const [opciones, setOpciones] = useState(null)
  const resolverRef = useRef(null)

  const confirmar = useCallback((o) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve
      setOpciones(typeof o === 'string' ? interpretarTexto(o) : o)
    })
  }, [])

  function cerrar(respuesta) {
    resolverRef.current?.(respuesta)
    resolverRef.current = null
    setOpciones(null)
  }

  const peligro = !!opciones?.peligro
  const Icono = peligro ? AlertTriangle : HelpCircle

  return (
    <ConfirmContext.Provider value={confirmar}>
      {children}
      <Dialog open={!!opciones} onOpenChange={(abierto) => !abierto && cerrar(false)}>
        <DialogContent size="sm" showCloseButton={false} className="gap-4">
          <div className="flex items-start gap-3">
            <span className={`w-10 h-10 rounded-control flex items-center justify-center shrink-0 ${
              peligro ? 'bg-tertiary-100 text-tertiary-500' : 'bg-primary-100 text-primary-700'
            }`}>
              <Icono size={20} />
            </span>
            <div className="min-w-0">
              <DialogTitle>{opciones?.titulo || (peligro ? '¿Seguro que quieres continuar?' : 'Confirmar')}</DialogTitle>
              {opciones?.mensaje && (
                <DialogDescription className="mt-1 text-neutral-600 whitespace-pre-line">{opciones.mensaje}</DialogDescription>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => cerrar(false)}>
              {opciones?.textoCancelar || 'Cancelar'}
            </Button>
            <Button type="button" variant={peligro ? 'destructive' : 'default'} autoFocus onClick={() => cerrar(true)}>
              {opciones?.textoConfirmar || (peligro ? 'Eliminar' : 'Confirmar')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  )
}
