'use client'

import { useEffect, useRef, useState } from 'react'
import { Flashlight, FlashlightOff, RotateCcw } from 'lucide-react'

export default function EscanerCamara({ activo, onDetectado }) {
  const contenedorRef = useRef(null)
  const scannerRef = useRef(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [linternaDisponible, setLinternaDisponible] = useState(false)
  const [linternaEncendida, setLinternaEncendida] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    if (!activo) return
    let cancelado = false
    setError('')
    setCargando(true)
    setLinternaDisponible(false)
    setLinternaEncendida(false)

    import('html5-qrcode').then(({ Html5Qrcode, Html5QrcodeSupportedFormats }) => {
      if (cancelado || !contenedorRef.current) return

      const id = 'lector-camara'
      contenedorRef.current.id = id

      // Solo formatos de código de barras reales (nada de QR): menos formatos
      // a probar por cada cuadro de video = detección más rápida y certera.
      const scanner = new Html5Qrcode(id, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.CODABAR,
        ],
        // En celulares Android/Chrome recientes usa el detector nativo del
        // navegador (mucho más rápido que decodificar cuadro por cuadro en JS).
        useBarCodeDetectorIfSupported: true,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false,
      })
      scannerRef.current = scanner

      scanner
        .start(
          // "exact" obliga a la cámara trasera; si el dispositivo no la tiene
          // (raro), cae automáticamente al intento con "environment" simple.
          { facingMode: { exact: 'environment' } },
          {
            fps: 15,
            qrbox: { width: 280, height: 140 },
            disableFlip: true,
            videoConstraints: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
              // Enfoque continuo: la cámara sigue ajustando el foco mientras
              // acercás el producto, en vez de enfocar una sola vez al abrir.
              advanced: [{ focusMode: 'continuous' }],
            },
          },
          (texto) => {
            onDetectado(texto)
          },
          () => {} // errores de frame individual, se ignoran (normal mientras enfoca)
        )
        .catch(() =>
          // Si falló por el "exact", reintenta sin forzar tanto la cámara trasera.
          scanner.start(
            { facingMode: 'environment' },
            {
              fps: 15,
              qrbox: { width: 280, height: 140 },
              disableFlip: true,
              videoConstraints: {
                facingMode: 'environment',
                advanced: [{ focusMode: 'continuous' }],
              },
            },
            (texto) => onDetectado(texto),
            () => {}
          )
        )
        .then(() => {
          if (cancelado) return
          setCargando(false)
          try {
            const capacidades = scanner.getRunningTrackCameraCapabilities?.()
            const linterna = capacidades?.torchFeature?.()
            if (linterna?.isSupported?.()) {
              setLinternaDisponible(true)
            }
          } catch (e) {
            // Este dispositivo/navegador no reporta control de linterna, se ignora.
          }
        })
        .catch(() => {
          if (cancelado) return
          setCargando(false)
          setError('No se pudo abrir la cámara. Revisa los permisos del navegador.')
        })
    })

    return () => {
      cancelado = true
      const scanner = scannerRef.current
      scannerRef.current = null

      if (!scanner) return

      // Algunas versiones de esta librería lanzan el error de forma
      // síncrona (no como promesa rechazada) si le pides detenerse
      // cuando todavía no había terminado de arrancar la cámara.
      try {
        const resultado = scanner.stop()
        if (resultado && typeof resultado.then === 'function') {
          resultado
            .then(() => {
              try { scanner.clear() } catch (e) {}
            })
            .catch(() => {})
        }
      } catch (e) {
        // El escáner no estaba corriendo todavía — no hay nada que detener, ignorar.
      }
    }
  }, [activo, intento])

  function alternarLinterna() {
    const scanner = scannerRef.current
    if (!scanner) return
    try {
      const capacidades = scanner.getRunningTrackCameraCapabilities?.()
      const linterna = capacidades?.torchFeature?.()
      if (linterna?.isSupported?.()) {
        const nuevoEstado = !linternaEncendida
        linterna.apply(nuevoEstado)
        setLinternaEncendida(nuevoEstado)
      }
    } catch (e) {
      // Sin soporte de linterna en este dispositivo, se ignora.
    }
  }

  if (!activo) return null

  return (
    <div>
      <div className="relative">
        <div ref={contenedorRef} className="w-full rounded-xl overflow-hidden bg-neutral-900 min-h-[220px]" />

        {linternaDisponible && (
          <button
            type="button"
            onClick={alternarLinterna}
            className={`absolute bottom-3 right-3 w-10 h-10 rounded-md flex items-center justify-center shadow-md transition-colors ${
              linternaEncendida ? 'bg-primary-400 text-neutral-900' : 'bg-white/90 text-neutral-700'
            }`}
          >
            {linternaEncendida ? <Flashlight size={18} /> : <FlashlightOff size={18} />}
          </button>
        )}
      </div>

      {cargando && !error && (
        <p className="text-xs text-neutral-400 mt-2 text-center">Abriendo cámara...</p>
      )}

      {error && (
        <div className="mt-2 text-center">
          <p className="text-xs text-tertiary-500">{error}</p>
          <button
            type="button"
            onClick={() => setIntento((i) => i + 1)}
            className="inline-flex items-center gap-1 text-xs text-primary-600 font-medium mt-1 hover:underline mx-auto"
          >
            <RotateCcw size={12} /> Reintentar
          </button>
        </div>
      )}
    </div>
  )
}
