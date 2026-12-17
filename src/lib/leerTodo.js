// Supabase entrega como máximo 1000 filas por consulta. Esta función lee TODAS las filas, de 1000 en 1000.
// Uso: const { data, error } = await leerTodo(() => supabase.from('productos').select('*').order('id'))
// IMPORTANTE: la consulta debe llevar un orden con una columna única (por ejemplo id) para que las páginas no se mezclen.
export async function leerTodo(construirConsulta, tam = 1000, maxPaginas = 60) {
  let todas = []
  for (let pagina = 0; pagina < maxPaginas; pagina++) {
    const { data, error } = await construirConsulta().range(pagina * tam, pagina * tam + tam - 1)
    if (error) return { data: null, error }
    const filas = Array.isArray(data) ? data : []
    todas = todas.concat(filas)
    if (filas.length < tam) break
  }
  return { data: todas, error: null }
}
