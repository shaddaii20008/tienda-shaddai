// Genera un color a partir de todo el espectro (no una lista chica fija),
// para que sea muy poco probable que dos clientes distintos coincidan.
// Se basa en el ID del cliente (único de verdad), no en el nombre —
// nombres que empiezan igual (ej. dos "J") ya no salen con el mismo color.
export function colorAvatar(idOTexto) {
  const texto = String(idOTexto || '')
  let hash = 0
  for (let i = 0; i < texto.length; i++) {
    hash = texto.charCodeAt(i) + ((hash << 5) - hash)
  }
  const tono = Math.abs(hash) % 360
  return `hsl(${tono}, 65%, 45%)`
}

export function inicialDe(nombre) {
  return (nombre || '?').trim().charAt(0).toUpperCase()
}
