import { createClient } from '@supabase/supabase-js'
import nodemailer from 'nodemailer'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

function rangoFechas(periodo) {
  const ahora = new Date()
  let desde = new Date(ahora)
  let etiqueta = ''

  if (periodo === 'diario') { desde.setDate(desde.getDate() - 1); etiqueta = 'Reporte diario' }
  else if (periodo === 'semanal') { desde.setDate(desde.getDate() - 7); etiqueta = 'Reporte semanal' }
  else if (periodo === 'mensual') { desde.setMonth(desde.getMonth() - 1); etiqueta = 'Reporte mensual' }
  else if (periodo === 'trimestral') { desde.setMonth(desde.getMonth() - 3); etiqueta = 'Reporte trimestral' }
  else if (periodo === 'anual') { desde.setFullYear(desde.getFullYear() - 1); etiqueta = 'Reporte anual' }

  return { desde, etiqueta }
}

async function calcularResumen(desde) {
  // ===== VENTAS Y GANANCIA =====
  const { data: filas } = await supabaseAdmin
    .from('reporte_ventas')
    .select('venta_id, producto_id, cantidad, precio_unitario, cantidad_devuelta, producto_nombre, anulada, fecha')
    .eq('anulada', false)
    .gte('fecha', desde.toISOString())

  const { data: productosData } = await supabaseAdmin
    .from('productos')
    .select('id, precio_compra, precio_venta, stock, activo')

  const costosPorProducto = {}
  ;(productosData || []).forEach((p) => { costosPorProducto[p.id] = Number(p.precio_compra) || 0 })

  let totalVendido = 0
  let gananciaVentas = 0
  const ventasUnicas = new Set()
  const porProducto = {}

  ;(filas || []).forEach((f) => {
    const cantidadNeta = Number(f.cantidad || 0) - Number(f.cantidad_devuelta || 0)
    if (cantidadNeta <= 0) return
    const precioUnit = Number(f.precio_unitario || 0)
    const monto = cantidadNeta * precioUnit
    const costoUnit = costosPorProducto[f.producto_id] ?? 0

    totalVendido += monto
    gananciaVentas += (precioUnit - costoUnit) * cantidadNeta
    ventasUnicas.add(f.venta_id)

    const nombre = f.producto_nombre || 'Producto'
    porProducto[nombre] = (porProducto[nombre] || 0) + cantidadNeta
  })

  const topProductos = Object.entries(porProducto).sort(([, a], [, b]) => b - a).slice(0, 5)
  const numVentas = ventasUnicas.size
  const ticketPromedio = numVentas > 0 ? totalVendido / numVentas : 0

  // ===== CAJA: INGRESOS Y EGRESOS DEL PERÍODO =====
  const { data: movimientos } = await supabaseAdmin
    .from('caja_movimientos')
    .select('tipo, monto')
    .gte('fecha', desde.toISOString())

  let ingresos = 0
  let egresos = 0
  ;(movimientos || []).forEach((m) => {
    if (m.tipo === 'ingreso') ingresos += Number(m.monto)
    else if (m.tipo === 'egreso') egresos += Number(m.monto)
  })
  const netoCaja = ingresos - egresos

  // ===== CRÉDITOS PENDIENTES DE CLIENTES =====
  const { data: clientes } = await supabaseAdmin
    .from('clientes_con_saldo')
    .select('nombre, saldo_pendiente')
    .gt('saldo_pendiente', 0)
    .order('saldo_pendiente', { ascending: false })

  const totalPorCobrar = (clientes || []).reduce((s, c) => s + Number(c.saldo_pendiente), 0)
  const topDeudores = (clientes || []).slice(0, 3)

  // ===== VALOR DE INVENTARIO (foto actual, no depende del período) =====
  const activos = (productosData || []).filter((p) => p.activo)
  const valorInventarioCosto = activos.reduce((s, p) => s + Number(p.precio_compra) * Number(p.stock), 0)
  const valorInventarioVenta = activos.reduce((s, p) => s + Number(p.precio_venta) * Number(p.stock), 0)

  return {
    totalVendido, numVentas, ticketPromedio, gananciaVentas, topProductos,
    ingresos, egresos, netoCaja,
    totalPorCobrar, topDeudores,
    valorInventarioCosto, valorInventarioVenta,
  }
}

function seccion(titulo, colorAcento, contenidoHTML) {
  return `
    <div style="background:#fff; border:1px solid #E5E5E5; border-radius:16px; padding:18px; margin-bottom:14px;">
      <p style="margin:0 0 10px 0; font-size:11px; font-weight:700; color:#9AA3B0; text-transform:uppercase; letter-spacing:0.05em;">
        <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${colorAcento}; margin-right:6px;"></span>
        ${titulo}
      </p>
      ${contenidoHTML}
    </div>
  `
}

function construirHTML(etiqueta, resumen) {
  const filasTop = resumen.topProductos
    .map(([nombre, cant]) => `
      <tr>
        <td style="padding:6px 0; font-size:14px; color:#202020;">${nombre}</td>
        <td style="padding:6px 0; font-size:14px; color:#6B6B6B; text-align:right;">${cant} unid.</td>
      </tr>
    `).join('') || '<tr><td style="color:#9AA3B0; font-size:13px;">Sin ventas en este período</td></tr>'

  const filasDeudores = resumen.topDeudores
    .map((c) => `
      <tr>
        <td style="padding:6px 0; font-size:14px; color:#202020;">${c.nombre}</td>
        <td style="padding:6px 0; font-size:14px; color:#D9553D; font-weight:600; text-align:right;">Q${Number(c.saldo_pendiente).toFixed(2)}</td>
      </tr>
    `).join('') || '<tr><td style="color:#9AA3B0; font-size:13px;">No tienes deudas pendientes 🎉</td></tr>'

  return `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background:#FAFAFA; padding:20px;">
      <div style="text-align:center; margin-bottom:20px;">
        <p style="font-size:12px; color:#9AA3B0; text-transform:uppercase; letter-spacing:0.05em; margin:0;">${etiqueta}</p>
        <p style="font-size:16px; font-weight:700; color:#202020; margin:4px 0 0 0;">Tienda Shaddai</p>
      </div>

      ${seccion('💰 Ventas', '#A8E63D', `
        <p style="font-size:28px; font-weight:800; color:#202020; margin:0 0 4px 0;">Q${resumen.totalVendido.toFixed(2)}</p>
        <p style="font-size:13px; color:#6B6B6B; margin:0;">${resumen.numVentas} venta(s) · Ticket promedio Q${resumen.ticketPromedio.toFixed(2)}</p>
      `)}

      ${seccion('📈 Ganancia estimada', '#7AB821', `
        <p style="font-size:22px; font-weight:800; color:#202020; margin:0;">Q${resumen.gananciaVentas.toFixed(2)}</p>
      `)}

      ${seccion('🏦 Caja del período', '#202020', `
        <table style="width:100%; border-collapse:collapse;">
          <tr><td style="padding:4px 0; font-size:14px; color:#6B6B6B;">Ingresos</td><td style="text-align:right; font-size:14px; color:#7AB821; font-weight:600;">+Q${resumen.ingresos.toFixed(2)}</td></tr>
          <tr><td style="padding:4px 0; font-size:14px; color:#6B6B6B;">Egresos</td><td style="text-align:right; font-size:14px; color:#D9553D; font-weight:600;">−Q${resumen.egresos.toFixed(2)}</td></tr>
          <tr><td style="padding:8px 0 0 0; font-size:14px; color:#202020; font-weight:700; border-top:1px solid #E5E5E5;">Neto</td><td style="padding:8px 0 0 0; text-align:right; font-size:14px; color:#202020; font-weight:700; border-top:1px solid #E5E5E5;">Q${resumen.netoCaja.toFixed(2)}</td></tr>
        </table>
      `)}

      ${seccion('👥 Créditos pendientes de cobro', '#D9553D', `
        <p style="font-size:20px; font-weight:800; color:#D9553D; margin:0 0 10px 0;">Q${resumen.totalPorCobrar.toFixed(2)}</p>
        <table style="width:100%; border-collapse:collapse;">${filasDeudores}</table>
      `)}

      ${seccion('🛒 Productos más vendidos', '#A8E63D', `
        <table style="width:100%; border-collapse:collapse;">${filasTop}</table>
      `)}

      ${seccion('📦 Valor de inventario actual', '#6B6B6B', `
        <table style="width:100%; border-collapse:collapse;">
          <tr><td style="padding:4px 0; font-size:14px; color:#6B6B6B;">A costo</td><td style="text-align:right; font-size:14px; color:#202020; font-weight:600;">Q${resumen.valorInventarioCosto.toFixed(2)}</td></tr>
          <tr><td style="padding:4px 0; font-size:14px; color:#6B6B6B;">A precio de venta</td><td style="text-align:right; font-size:14px; color:#202020; font-weight:600;">Q${resumen.valorInventarioVenta.toFixed(2)}</td></tr>
        </table>
      `)}

      <p style="color:#9AA3B0; font-size:11px; text-align:center; margin-top:20px;">Enviado automáticamente por tu sistema Tienda Shaddai.</p>
    </div>
  `
}

export async function enviarReporte(periodo) {
  const { data: config } = await supabaseAdmin
    .from('configuracion_reportes_correo')
    .select('*')
    .eq('id', 1)
    .single()

  const claveActivo = {
    diario: 'activo_diario', semanal: 'activo_semanal', mensual: 'activo_mensual',
    trimestral: 'activo_trimestral', anual: 'activo_anual',
  }[periodo]

  if (!config || !config[claveActivo] || !config.correos_destino || config.correos_destino.length === 0) {
    return { omitido: true, razon: 'Reporte no activado o sin correos configurados' }
  }

  const { desde, etiqueta } = rangoFechas(periodo)
  const resumen = await calcularResumen(desde)
  const html = construirHTML(etiqueta, resumen)

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  })

  await transporter.sendMail({
    from: `"Tienda Shaddai" <${process.env.GMAIL_USER}>`,
    to: config.correos_destino.join(','),
    subject: `${etiqueta} — Q${resumen.totalVendido.toFixed(2)}`,
    html,
  })

  return { enviado: true, correos: config.correos_destino.length }
}
