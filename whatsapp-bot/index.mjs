import { makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } from '@whiskeysockets/baileys'
import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import qrcode from 'qrcode-terminal'
import pino from 'pino'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Lee las mismas variables que usa tu app web (.env.local en la raíz del proyecto)
dotenv.config({ path: path.resolve(__dirname, '../.env.local') })

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const MI_NUMERO = process.env.MI_NUMERO_WHATSAPP // ej: 50212345678 (sin +, sin espacios)
const INTERVALO_MINUTOS = 15

if (!MI_NUMERO) {
  console.error('❌ Falta MI_NUMERO_WHATSAPP en .env.local (ej: 50212345678, sin + ni espacios)')
  process.exit(1)
}

function diasEntre(fechaISO) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const f = new Date(fechaISO); f.setHours(0, 0, 0, 0)
  return Math.round((hoy - f) / 86400000)
}

function diasHastaProximoDiaSemana(diaSemana) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  let diff = diaSemana - hoy.getDay()
  if (diff < 0) diff += 7
  return diff
}

function diasHastaProximoDiaMes(diaMes) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  let candidato = new Date(hoy.getFullYear(), hoy.getMonth(), diaMes)
  if (candidato < hoy) candidato = new Date(hoy.getFullYear(), hoy.getMonth() + 1, diaMes)
  return Math.round((candidato - hoy) / 86400000)
}

async function recolectarAlertas() {
  const lista = []
  const hoyStr = new Date().toISOString().slice(0, 10)

  const { data: notificadas } = await supabaseAdmin
    .from('automatizaciones_notificadas_whatsapp')
    .select('tipo, referencia_id')
    .eq('fecha', hoyStr)
  const yaNotificadas = new Set((notificadas || []).map((n) => `${n.tipo}:${n.referencia_id}`))
  const noNotificada = (tipo, id) => !yaNotificadas.has(`${tipo}:${id}`)

  // Stock bajo
  const { data: productos } = await supabaseAdmin
    .from('productos').select('id, nombre, stock, stock_minimo').eq('activo', true)
  ;(productos || [])
    .filter((p) => p.stock <= p.stock_minimo && p.stock >= 0 && noNotificada('stock', p.id))
    .forEach((p) => {
      lista.push({ tipo: 'stock', id: p.id, texto: `📦 Stock bajo: *${p.nombre}* (quedan ${p.stock})` })
    })

  // Stock negativo (vendiste sin tener stock — revisar inventario)
  ;(productos || [])
    .filter((p) => p.stock < 0 && noNotificada('stock_negativo', p.id))
    .forEach((p) => {
      lista.push({ tipo: 'stock_negativo', id: p.id, texto: `🚨 Stock NEGATIVO: *${p.nombre}* (${p.stock}) — revisa el inventario` })
    })

  // Precio faltante
  const { data: todosProductos } = await supabaseAdmin
    .from('productos').select('id, nombre, precio_compra, precio_venta').eq('activo', true)
  ;(todosProductos || [])
    .filter((p) => (Number(p.precio_compra) <= 0 || Number(p.precio_venta) <= 0) && noNotificada('precio_faltante', p.id))
    .forEach((p) => {
      lista.push({ tipo: 'precio_faltante', id: p.id, texto: `🏷️ Falta precio: *${p.nombre}* — complétalo en Inventario` })
    })

  // Clientes con deuda de 15+ días
  const { data: deudas } = await supabaseAdmin.from('clientes_deuda_antigua').select('*')
  ;(deudas || [])
    .filter((c) => noNotificada('deuda', c.id))
    .forEach((c) => {
      const dias = diasEntre(c.fecha_deuda_mas_antigua)
      if (dias >= 15) {
        lista.push({ tipo: 'deuda', id: c.id, texto: `💰 *${c.nombre}* debe hace ${dias} días — Q${Number(c.saldo_pendiente).toFixed(2)}` })
      }
    })

  // Visitas de proveedor (hoy o mañana)
  const { data: proveedores } = await supabaseAdmin
    .from('proveedores').select('id, nombre, dia_visita').not('dia_visita', 'is', null)
  ;(proveedores || []).forEach((p) => {
    const dias = diasHastaProximoDiaSemana(p.dia_visita)
    if (dias <= 1 && noNotificada('visita', p.id)) {
      const cuando = dias === 0 ? 'hoy' : 'mañana'
      lista.push({ tipo: 'visita', id: p.id, texto: `🚚 Visita de *${p.nombre}* — ${cuando}` })
    }
  })

  // Recordatorios personalizados (hoy o mañana)
  const { data: recordatorios } = await supabaseAdmin
    .from('recordatorios_personalizados').select('*').eq('activo', true)
  ;(recordatorios || []).forEach((r) => {
    let dias = null
    if (r.tipo === 'una_vez' && r.fecha) dias = -diasEntre(r.fecha)
    else if (r.tipo === 'semanal' && r.dia_semana !== null) dias = diasHastaProximoDiaSemana(r.dia_semana)
    else if (r.tipo === 'mensual' && r.dia_mes !== null) dias = diasHastaProximoDiaMes(r.dia_mes)

    if (dias !== null && dias >= 0 && dias <= 1 && noNotificada('recordatorio', r.id)) {
      const cuando = dias === 0 ? 'hoy' : 'mañana'
      lista.push({ tipo: 'recordatorio', id: r.id, texto: `⏰ *${r.titulo}* — ${cuando}` })
    }
  })

  return lista
}

async function marcarNotificadas(alertas) {
  const hoyStr = new Date().toISOString().slice(0, 10)
  const filas = alertas.map((a) => ({ tipo: a.tipo, referencia_id: a.id, fecha: hoyStr }))
  if (filas.length > 0) {
    await supabaseAdmin.from('automatizaciones_notificadas_whatsapp').insert(filas)
  }
}

async function revisarYNotificar(sock) {
  console.log(`[${new Date().toLocaleTimeString('es-GT')}] Revisando alertas...`)
  const alertas = await recolectarAlertas()

  if (alertas.length === 0) {
    console.log('Sin alertas nuevas.')
    return
  }

  const mensaje = '*Tienda Shaddai — Alertas*\n\n' + alertas.map((a) => a.texto).join('\n')
  const jid = `${MI_NUMERO}@s.whatsapp.net`

  await sock.sendMessage(jid, { text: mensaje })
  await marcarNotificadas(alertas)
  console.log(`✅ Enviadas ${alertas.length} alerta(s) por WhatsApp.`)
}

async function iniciar() {
  const { state, saveCreds } = await useMultiFileAuthState(path.resolve(__dirname, 'auth'))

  const sock = makeWASocket({
    auth: state,
    browser: Browsers.ubuntu('Tienda Shaddai Bot'),
    logger: pino({ level: 'silent' }),
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update

    if (qr) {
      console.log('\n📱 Escanea este código QR desde tu teléfono:')
      console.log('WhatsApp → Configuración → Dispositivos vinculados → Vincular un dispositivo\n')
      qrcode.generate(qr, { small: true })
    }

    if (connection === 'close') {
      const debeReconectar =
        lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut
      console.log('Conexión cerrada.', debeReconectar ? 'Reconectando...' : 'Sesión cerrada — borra la carpeta auth/ y vuelve a correr el bot para escanear de nuevo.')
      if (debeReconectar) iniciar()
    } else if (connection === 'open') {
      console.log('✅ Conectado a WhatsApp — Tienda Shaddai Bot activo')
      console.log(`Revisando alertas cada ${INTERVALO_MINUTOS} minutos...\n`)
      revisarYNotificar(sock)
      setInterval(() => revisarYNotificar(sock), INTERVALO_MINUTOS * 60 * 1000)
    }
  })
}

iniciar()
