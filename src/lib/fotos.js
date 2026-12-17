// Reduce una foto (por ejemplo de la cámara del celular, que pesa varios MB) a un JPG liviano
// para que suba rápido aunque el internet sea lento y no llene el almacenamiento.
export async function reducirImagen(archivo, maximo = 900, calidad = 0.82) {
  try {
    const url = URL.createObjectURL(archivo)
    const img = await new Promise((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = reject
      i.src = url
    })
    const escala = Math.min(1, maximo / Math.max(img.width, img.height))
    const ancho = Math.round(img.width * escala)
    const alto = Math.round(img.height * escala)
    const lienzo = document.createElement('canvas')
    lienzo.width = ancho
    lienzo.height = alto
    const ctx = lienzo.getContext('2d')
    ctx.fillStyle = '#fff' // fondo blanco para PNG con transparencia
    ctx.fillRect(0, 0, ancho, alto)
    ctx.drawImage(img, 0, 0, ancho, alto)
    URL.revokeObjectURL(url)
    const blob = await new Promise((resolve) => lienzo.toBlob(resolve, 'image/jpeg', calidad))
    return blob || archivo
  } catch {
    return archivo // si algo falla se sube la original
  }
}
