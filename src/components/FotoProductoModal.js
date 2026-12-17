'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Camera, ImagePlus, Globe, Loader2, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { reducirImagen } from '@/lib/fotos'
import { buscarProductoOFF } from '@/lib/buscarProductoOFF'
import { useEsMovil } from '@/lib/useEsMovil'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useConfirmar } from '@/components/ConfirmDialog'

// Ventana para poner, cambiar o quitar la foto de un producto del inventario.
// Funciona igual en celular (cámara o galería) y en computadora (archivo, enlace u Open Food Facts).
export default function FotoProductoModal({ producto, onCerrar, onGuardada }) {
  const confirmarAccion = useConfirmar()
  const esMovil = useEsMovil()
  const inputCamaraRef = useRef(null)
  const inputArchivoRef = useRef(null)
  const [nueva, setNueva] = useState(null) // url pendiente de guardar
  const [subiendo, setSubiendo] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [enlace, setEnlace] = useState('')

  const mostrada = nueva ?? producto?.imagen_url ?? null

  async function alElegirArchivo(e) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    setSubiendo(true)
    const liviana = await reducirImagen(archivo)
    const ruta = `producto-${producto.id}-${Date.now()}.jpg`
    const { error } = await supabase.storage.from('conteo-fotos').upload(ruta, liviana, { contentType: 'image/jpeg' })
    setSubiendo(false)
    if (error) {
      toast.error('No se pudo subir la foto', { description: error.message })
      return
    }
    const { data } = supabase.storage.from('conteo-fotos').getPublicUrl(ruta)
    setNueva(data.publicUrl)
  }

  async function buscarEnOFF() {
    if (!producto.codigo_barras) return
    setBuscando(true)
    const r = await buscarProductoOFF(producto.codigo_barras)
    setBuscando(false)
    if (r.encontrado && r.imagen) {
      setNueva(r.imagen)
      toast.success('Foto encontrada en Open Food Facts')
    } else {
      toast.info(r.error ? 'No se pudo consultar Open Food Facts' : 'Open Food Facts no tiene foto de este código')
    }
  }

  function usarEnlace() {
    const url = enlace.trim()
    if (!/^https?:\/\//i.test(url)) {
      toast.error('El enlace debe empezar con http:// o https://')
      return
    }
    setNueva(url)
    setEnlace('')
  }

  async function guardarUrl(url) {
    setGuardando(true)
    const { data, error } = await supabase
      .from('productos')
      .update({ imagen_url: url })
      .eq('id', producto.id)
      .select('id')
    setGuardando(false)
    if (error || !data || data.length === 0) {
      toast.error('No se pudo guardar la foto', { description: error?.message || 'No tienes permiso de Inventario para editar productos.' })
      return
    }
    toast.success(url ? 'Foto guardada' : 'Foto quitada', { description: producto.nombre })
    onGuardada?.(url)
    onCerrar()
  }

  async function quitar() {
    if (await confirmarAccion(`¿Quitar la foto de «${producto.nombre}»?`)) guardarUrl(null)
  }

  return (
    <Dialog open={!!producto} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle className="pr-10 leading-tight">{producto?.nombre}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="w-full h-56 rounded-card bg-neutral-100 overflow-hidden flex items-center justify-center">
            {subiendo ? (
              <Loader2 className="animate-spin text-neutral-500" />
            ) : mostrada ? (
              <img referrerPolicy="no-referrer" src={mostrada} alt={producto?.nombre} className="w-full h-full object-contain" />
            ) : (
              <div className="text-center text-neutral-500 text-sm"><ImagePlus className="mx-auto mb-1" /> Sin foto</div>
            )}
          </div>

          <input ref={inputCamaraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={alElegirArchivo} />
          <input ref={inputArchivoRef} type="file" accept="image/*" className="hidden" onChange={alElegirArchivo} />

          <div className={`grid gap-2 ${esMovil ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {esMovil && (
              <Button type="button" variant="outline" onClick={() => inputCamaraRef.current?.click()} disabled={subiendo}>
                <Camera size={16} className="mr-1.5" /> Tomar foto
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => inputArchivoRef.current?.click()} disabled={subiendo}>
              <ImagePlus size={16} className="mr-1.5" /> {esMovil ? 'Galería' : 'Elegir archivo'}
            </Button>
          </div>

          {producto?.codigo_barras && (
            <Button type="button" variant="outline" onClick={buscarEnOFF} disabled={buscando || subiendo}>
              {buscando ? <Loader2 size={16} className="mr-1.5 animate-spin" /> : <Globe size={16} className="mr-1.5" />}
              Buscar en Open Food Facts
            </Button>
          )}

          <div className="flex gap-2">
            <Input
              value={enlace}
              onChange={(e) => setEnlace(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), usarEnlace())}
              placeholder="O pega un enlace de imagen (https://...)"
            />
            <Button type="button" variant="outline" onClick={usarEnlace} disabled={!enlace.trim()}>Usar</Button>
          </div>

          <div className="flex gap-2 pt-1">
            {producto?.imagen_url && !nueva && (
              <Button type="button" variant="danger" onClick={quitar} disabled={guardando}>
                <Trash2 size={16} />
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onCerrar} className="flex-1">Cancelar</Button>
            <Button type="button" onClick={() => guardarUrl(nueva)} disabled={!nueva || guardando || subiendo} className="flex-1">
              {guardando ? 'Guardando...' : 'Guardar foto'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
