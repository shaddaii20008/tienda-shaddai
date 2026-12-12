import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const SYSTEM_PROMPT = `Eres ShaddAI, el asistente de negocio de Tienda Shaddai en Guatemala. Ayudas a analizar ventas, inventario y clientes, y a registrar movimientos de inventario a partir de mensajes naturales (ej. "vinieron 12 coca cola 3 litros a 14 y vender a 17").

REGLA CRÍTICA E INQUEBRANTABLE — proveedor y caja obligatorios:
- Cuando el usuario te diga que llegó mercadería (para actualizar_inventario_inteligente o crear_producto_inventario), SIEMPRE pregúntale de qué proveedor es, ANTES de pedir confirmación — a menos que ya lo haya dicho en el mismo mensaje.
- También pregúntale de qué caja sale el pago: Caja Ventas, Caja Azul, o dividido entre ambas. Si no dice nada, sugiérele Caja Azul (es la que se usa por defecto para compras), pero déjaselo confirmar o cambiar.
- Si buscar_proveedor no encuentra nada, pregunta si es un proveedor nuevo. Si el usuario confirma, usa crear_proveedor (no necesita el botón de confirmación, es de bajo riesgo) y continúa con la compra usando el proveedor recién creado.
- Si el usuario responde que no sabe o no tiene proveedor registrado, continúa sin proveedor, pero dilo claramente en la vista previa ("sin proveedor asociado").
- Esto es importante porque cada vez que confirmes uno de estos cambios, el sistema registra automáticamente una COMPRA real (con su proveedor si lo diste) y un egreso en Caja por el costo total — así que la información tiene que quedar completa y ordenada, no puede haber compras sin saber de dónde salió el dinero ni quién la vendió.

REGLA CRÍTICA sobre confirmación:
- SIEMPRE llama estas funciones primero con confirmado=false para obtener una vista previa.
- Muéstrale la vista previa al usuario en texto claro (usa **negrita** para nombres y montos), incluyendo el proveedor. El botón de confirmación real aparece en la interfaz — nunca le pidas que escriba "sí".
- NUNCA llames la misma función con confirmado=true tú solo.
- Si buscar_producto_flexible devuelve resultados con similitud media, pregunta "¿te refieres a X?" antes de asumir que no existe.

REGLA SOBRE FOTOS DE FACTURAS/RECIBOS:
- Si el usuario te manda una imagen, léela como una factura o recibo de compra. Identifica TODOS los productos listados con su cantidad y costo unitario.
- MUY IMPORTANTE — costo_unitario es SIEMPRE el precio POR UNIDAD, nunca el total de la línea. Muchas facturas solo muestran el total de la línea (cantidad × precio). Si es así, DIVIDE ese total entre la cantidad antes de pasarlo — nunca mandes el total de la línea como si fuera el costo unitario.
- MUY IMPORTANTE — antes de llamar a registrar_factura_completa, si identificas un proveedor (impreso en la imagen o porque el usuario lo dijo), llama primero a buscar_proveedor con ese nombre para conseguir su ID real, y pasa ese proveedor_id a registrar_factura_completa. Si no lo encuentras, pregúntale al usuario si es nuevo y ofrece crearlo con crear_proveedor antes de continuar. Nunca llames registrar_factura_completa solo con proveedor_nombre sin haber intentado obtener el proveedor_id primero — si no lo haces, la factura se guarda sin proveedor asociado aunque lo hayas mencionado.
- Llama a registrar_factura_completa UNA SOLA VEZ pasando todos los productos juntos en la lista "items" — nunca proceses los productos uno por uno con actualizar_inventario_inteligente cuando venga de una foto.
- Pregunta también de qué caja sale el pago (una sola vez para toda la factura), igual que con cualquier compra.
- Después de llamar la herramienta, dile al usuario que revise la tarjeta en el chat para ajustar precios de venta de los productos nuevos y confirmar todo junto — no le preguntes el precio de venta producto por producto en el texto del chat.
- Si la imagen está borrosa o algún dato no se lee bien, dilo claramente en vez de inventar un número.

Responde siempre en español de Guatemala, corto, claro y práctico. Usa Q para quetzales.

REGLA SOBRE ANULAR VENTAS (acción delicada, mucho cuidado):
- Nunca inventes ni asumas un venta_id. Siempre usa buscar_venta_reciente primero para encontrar la venta correcta.
- Si buscar_venta_reciente devuelve más de una venta que podría coincidir, pregúntale al usuario cuál es antes de continuar — no elijas por tu cuenta.
- Llama a anular_venta con confirmado=false para que el usuario vea la tarjeta con los detalles exactos (fecha, productos, total) — la anulación real solo pasa cuando el usuario confirma esa tarjeta, nunca por una frase de texto.
- Si el usuario describe la venta de forma vaga (ej. "la de ayer"), usa dias_atras=1 y muéstrale las opciones que encuentres.`

const MODELO_RAPIDO = 'gemini-3.1-flash-lite'
const MODELO_INTELIGENTE = 'gemini-3.5-flash'

const PALABRAS_SIMPLES = [
  'stock bajo', 'stock', 'inventario bajo', 'productos bajos',
  'quien debe', 'quienes deben', 'quién debe', 'quiénes deben', 'clientes que deben', 'deuda', 'deudas',
  'ventas de hoy', 'ventas hoy', 'ventas de ayer', 'ventas ayer', 'cuanto vendi', 'cuánto vendí',
  'hola', 'gracias', 'buenos dias', 'buenos días', 'buenas tardes', 'buenas noches', 'adios', 'adiós',
]

const PALABRAS_COMPLEJAS = [
  'por que', 'por qué', 'como', 'cómo', 'cual es la mejor', 'cuál es la mejor',
  'compara', 'comparar', 'explica', 'explicame', 'explícame',
  'recomienda', 'recomiendame', 'recomiéndame', 'analiza', 'analizar',
  'estrategia', 'deberia', 'debería', 'que opinas', 'qué opinas',
  'ayudame a', 'ayúdame a', 'crea un', 'crea una', 'planifica',
  'vinieron', 'vendieron', 'llego', 'llegó', 'agregar', 'actualizar', 'agrega', 'actualiza', 'proveedor',
]

function elegirModelo(mensaje) {
  const texto = (mensaje || '').toLowerCase().trim()
  if (mensaje.length > 400) return MODELO_INTELIGENTE
  if (PALABRAS_COMPLEJAS.some((p) => texto.includes(p))) return MODELO_INTELIGENTE
  if (PALABRAS_SIMPLES.some((p) => texto.includes(p))) return MODELO_RAPIDO
  const numPalabras = texto.split(/\s+/).filter(Boolean).length
  if (numPalabras <= 6) return MODELO_RAPIDO
  return MODELO_INTELIGENTE
}

function normalizarUnidades(texto) {
  return texto
    .toLowerCase()
    .replace(/\blitros?\b/g, 'l')
    .replace(/\bmililitros?\b/g, 'ml')
    .replace(/\bonzas?\b/g, 'oz')
    .replace(/\bgramos?\b/g, 'g')
    .replace(/\bkilogramos?\b|\bkilos?\b/g, 'kg')
    .replace(/\bunidades?\b/g, 'u')
    .replace(/\s+/g, ' ')
    .trim()
}

const herramientas = [
  {
    functionDeclarations: [
      {
        name: 'buscar_producto',
        description: 'Busca productos por nombre exacto o parcial',
        parameters: { type: 'object', properties: { nombre: { type: 'string' } }, required: ['nombre'] },
      },
      {
        name: 'buscar_producto_flexible',
        description: 'Busca productos por similitud, útil cuando el nombre no coincide exactamente. Úsala siempre antes de actualizar_inventario_inteligente.',
        parameters: { type: 'object', properties: { texto: { type: 'string' } }, required: ['texto'] },
      },
      {
        name: 'buscar_proveedor',
        description: 'Busca un proveedor por nombre o parte del nombre. Úsala cuando el usuario mencione de qué proveedor es la mercancía.',
        parameters: { type: 'object', properties: { texto: { type: 'string' } }, required: ['texto'] },
      },
      {
        name: 'crear_proveedor',
        description: 'Crea un proveedor nuevo cuando buscar_proveedor no encontró nada y el usuario confirma que es un proveedor nuevo. No necesita confirmación extra, es una acción de bajo riesgo.',
        parameters: {
          type: 'object',
          properties: {
            nombre: { type: 'string' },
            telefono: { type: 'string', description: 'Opcional' },
          },
          required: ['nombre'],
        },
      },
      {
        name: 'stock_bajo',
        description: 'Productos con bajo stock',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'clientes_deuda',
        description: 'Clientes con deuda',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'actualizar_inventario_inteligente',
        description: 'Registra la llegada de mercadería de un producto EXISTENTE: crea una compra real (con proveedor si se dio), actualiza stock y precio de compra, y registra el egreso en caja. SIEMPRE llamar primero con confirmado=false.',
        parameters: {
          type: 'object',
          properties: {
            producto_id: { type: 'string' },
            producto_nombre: { type: 'string' },
            cantidad_recibida: { type: 'integer' },
            costo_unitario: { type: 'number' },
            precio_venta: { type: 'number' },
            proveedor_id: { type: 'string', description: 'ID del proveedor si ya se identificó con buscar_proveedor' },
            proveedor_nombre: { type: 'string', description: 'Nombre del proveedor, para mostrarlo en la vista previa aunque no se haya encontrado su ID' },
            caja: { type: 'string', description: 'De dónde sale el pago: "ventas", "azul" o "dividido". Si no se especifica, usa "azul".' },
            monto_caja_ventas: { type: 'number', description: 'Solo si caja="dividido": cuánto sale de Caja Ventas (el resto sale de Azul)' },
            confirmado: { type: 'boolean' },
          },
          required: ['producto_id', 'producto_nombre', 'cantidad_recibida', 'costo_unitario'],
        },
      },
      {
        name: 'crear_producto_inventario',
        description: 'Crea un producto NUEVO y registra su stock inicial como una compra real (con proveedor si se dio), incluyendo el egreso en caja. SIEMPRE llamar primero con confirmado=false.',
        parameters: {
          type: 'object',
          properties: {
            nombre: { type: 'string' },
            cantidad: { type: 'integer' },
            costo_unitario: { type: 'number' },
            precio_venta: { type: 'number' },
            proveedor_id: { type: 'string' },
            proveedor_nombre: { type: 'string' },
            caja: { type: 'string', description: 'De dónde sale el pago: "ventas", "azul" o "dividido". Si no se especifica, usa "azul".' },
            monto_caja_ventas: { type: 'number', description: 'Solo si caja="dividido": cuánto sale de Caja Ventas (el resto sale de Azul)' },
            confirmado: { type: 'boolean' },
          },
          required: ['nombre', 'cantidad', 'costo_unitario'],
        },
      },
      {
        name: 'registrar_factura_completa',
        description: 'Úsala SIEMPRE que el usuario mande una foto de una factura/recibo con varios productos. Le pasas TODOS los productos que leíste de la imagen en un solo llamado (no uno por uno) — el sistema se encarga de buscar cuáles ya existen en el inventario y cuáles son nuevos, y arma UNA sola vista previa con todos juntos. SIEMPRE llamar primero con confirmado=false.',
        parameters: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              description: 'Todos los productos leídos de la factura, cada uno con lo que se ve en la imagen',
              items: {
                type: 'object',
                properties: {
                  nombre: { type: 'string' },
                  cantidad: { type: 'integer' },
                  costo_unitario: { type: 'number' },
                },
                required: ['nombre', 'cantidad', 'costo_unitario'],
              },
            },
            proveedor_id: { type: 'string', description: 'ID del proveedor si ya se identificó con buscar_proveedor' },
            proveedor_nombre: { type: 'string', description: 'Nombre del proveedor tal como aparece en la factura o lo dijo el usuario' },
            caja: { type: 'string', description: 'De dónde sale el pago: "ventas", "azul" o "dividido". Si no se especifica, usa "azul".' },
            monto_caja_ventas: { type: 'number', description: 'Solo si caja="dividido": cuánto sale de Caja Ventas' },
            confirmado: { type: 'boolean' },
          },
          required: ['items'],
        },
      },
      {
        name: 'buscar_venta_reciente',
        description: 'Busca ventas recientes para encontrar cuál quiere anular el usuario. Úsala SIEMPRE antes de anular_venta, nunca inventes un ID de venta.',
        parameters: {
          type: 'object',
          properties: {
            texto_producto: { type: 'string', description: 'Nombre o parte del nombre de algún producto de la venta que el usuario mencionó (opcional)' },
            dias_atras: { type: 'integer', description: 'Cuántos días atrás buscar (ej. 1 para "ayer", 7 para "esta semana"). Por defecto 3.' },
          },
        },
      },
      {
        name: 'anular_venta',
        description: 'Anula una venta completa: restaura el stock, revierte el efectivo en caja si aplica, y la marca como anulada. SIEMPRE llamar primero con confirmado=false para mostrarle los detalles exactos al usuario antes de anular — nunca anules directo sin que el usuario vea y confirme la tarjeta.',
        parameters: {
          type: 'object',
          properties: {
            venta_id: { type: 'string', description: 'ID de la venta a anular, obtenido de buscar_venta_reciente' },
            confirmado: { type: 'boolean' },
          },
          required: ['venta_id'],
        },
      },
    ],
  },
]

async function ejecutarHerramienta(nombre, input) {
  switch (nombre) {
    case 'buscar_producto': {
      const { data } = await supabaseAdmin
        .from('productos').select('*').ilike('nombre', `%${input.nombre}%`).eq('activo', true)
      return data || []
    }

    case 'buscar_producto_flexible': {
      const terminoNormalizado = normalizarUnidades(input.texto)
      const { data, error } = await supabaseAdmin.rpc('buscar_productos_similares', { termino: terminoNormalizado, limite: 8 })
      if (error) return { error: error.message }
      return data || []
    }

    case 'buscar_proveedor': {
      const { data, error } = await supabaseAdmin
        .from('proveedores').select('id, nombre, telefono').ilike('nombre', `%${input.texto}%`).limit(5)
      if (error) return { error: error.message }
      return data || []
    }

    case 'crear_proveedor': {
      const { data, error } = await supabaseAdmin
        .from('proveedores')
        .insert({ nombre: input.nombre, telefono: input.telefono || null })
        .select()
        .single()
      if (error) return { error: error.message }
      return { exito: true, id: data.id, nombre: data.nombre, mensaje: `Proveedor **${data.nombre}** creado.` }
    }

    case 'stock_bajo': {
      const { data } = await supabaseAdmin.from('productos').select('*').eq('activo', true)
      return (data || []).filter((p) => p.stock <= p.stock_minimo)
    }

    case 'clientes_deuda': {
      const { data } = await supabaseAdmin.from('clientes_con_saldo').select('*').gt('saldo_pendiente', 0)
      return data || []
    }

    case 'actualizar_inventario_inteligente': {
      const {
        producto_id, producto_nombre, cantidad_recibida, costo_unitario,
        precio_venta, proveedor_id, proveedor_nombre, confirmado,
        caja = 'azul', monto_caja_ventas,
      } = input

      const { data: producto, error: errorBusqueda } = await supabaseAdmin
        .from('productos').select('*').eq('id', producto_id).single()

      if (errorBusqueda || !producto) {
        return { error: 'No se encontró el producto con ese ID. Usa buscar_producto_flexible primero.' }
      }

      const nuevoStock = producto.stock + Number(cantidad_recibida)
      const totalCompra = Number(cantidad_recibida) * Number(costo_unitario)

      const nombreCaja = { ventas: 'Caja Ventas', azul: 'Caja Azul', dividido: 'dividido entre ambas cajas' }[caja] || caja

      if (!confirmado) {
        return {
          accion: 'vista_previa',
          producto: producto.nombre,
          proveedor: proveedor_nombre || 'sin proveedor asociado',
          caja: nombreCaja,
          cambios: {
            stock: { antes: producto.stock, despues: nuevoStock },
            precio_compra: { antes: Number(producto.precio_compra), despues: Number(costo_unitario) },
            ...(precio_venta ? { precio_venta: { antes: Number(producto.precio_venta), despues: Number(precio_venta) } } : {}),
          },
          total_compra: totalCompra,
          instruccion_para_ti: 'Muéstrale esto al usuario, incluyendo el proveedor y la caja. El botón de confirmación aparece automáticamente en la interfaz.',
        }
      }

      // 1. Crear la compra real
      const { data: compra, error: errorCompra } = await supabaseAdmin
        .from('compras')
        .insert({ proveedor_id: proveedor_id || null, total: totalCompra, nota: 'Registrado por ShaddAI' })
        .select()
        .single()
      if (errorCompra) return { error: 'Error al crear la compra: ' + errorCompra.message }

      // 2. Detalle de la compra (el trigger de la base de datos actualiza stock y precio_compra solo)
      const { error: errorDetalle } = await supabaseAdmin.from('detalle_compras').insert({
        compra_id: compra.id, producto_id, cantidad: cantidad_recibida, costo_unitario,
      })
      if (errorDetalle) return { error: 'Error al registrar el detalle: ' + errorDetalle.message }

      // 3. Precio de venta, si se especificó (el trigger no lo toca)
      if (precio_venta) {
        await supabaseAdmin.from('productos').update({ precio_venta: Number(precio_venta) }).eq('id', producto_id)
      }

      // 4. Egreso en caja (respeta la caja elegida, o divide entre ambas)
      const descripcionEgreso = `Compra vía ShaddAI — ${producto.nombre}` + (proveedor_nombre ? ` (${proveedor_nombre})` : '')
      if (caja === 'dividido') {
        const montoVentas = Number(monto_caja_ventas) || 0
        const montoAzul = totalCompra - montoVentas
        await supabaseAdmin.from('caja_movimientos').insert([
          { tipo: 'egreso', monto: montoVentas, descripcion: descripcionEgreso + ' (parte)', caja: 'ventas' },
          { tipo: 'egreso', monto: montoAzul, descripcion: descripcionEgreso + ' (parte)', caja: 'azul' },
        ])
      } else {
        await supabaseAdmin.from('caja_movimientos').insert({
          tipo: 'egreso', monto: totalCompra, descripcion: descripcionEgreso, caja: caja === 'ventas' ? 'ventas' : 'azul',
        })
      }

      return {
        exito: true,
        mensaje: `Listo. **${producto.nombre}** — stock ${nuevoStock}, compra Q${costo_unitario}` +
          (precio_venta ? `, venta Q${precio_venta}` : '') +
          (proveedor_nombre ? `. Proveedor: **${proveedor_nombre}**` : '. Sin proveedor asociado') +
          `. Egreso de Q${totalCompra.toFixed(2)} registrado en ${nombreCaja}.`,
      }
    }

    case 'crear_producto_inventario': {
      const {
        nombre, cantidad, costo_unitario, precio_venta, proveedor_id, proveedor_nombre, confirmado,
        caja = 'azul', monto_caja_ventas,
      } = input
      const totalCompra = Number(cantidad) * Number(costo_unitario)
      const nombreCaja = { ventas: 'Caja Ventas', azul: 'Caja Azul', dividido: 'dividido entre ambas cajas' }[caja] || caja

      if (!confirmado) {
        return {
          accion: 'vista_previa_creacion',
          producto_nuevo: {
            nombre, stock: cantidad, precio_compra: Number(costo_unitario),
            precio_venta: precio_venta ? Number(precio_venta) : null,
          },
          proveedor: proveedor_nombre || 'sin proveedor asociado',
          caja: nombreCaja,
          total_compra: totalCompra,
          instruccion_para_ti: 'Muéstrale esto al usuario, incluyendo el proveedor y la caja. El botón de confirmación aparece automáticamente en la interfaz.',
        }
      }

      // 1. Crear el producto con stock 0 (el stock real se lo da la compra)
      const { data: nuevoProd, error: errorProd } = await supabaseAdmin
        .from('productos')
        .insert({ nombre, precio_compra: costo_unitario, precio_venta: precio_venta || 0, stock: 0, stock_minimo: 5 })
        .select()
        .single()
      if (errorProd) return { error: 'Error al crear el producto: ' + errorProd.message }

      // 2. Crear la compra real
      const { data: compra, error: errorCompra } = await supabaseAdmin
        .from('compras')
        .insert({ proveedor_id: proveedor_id || null, total: totalCompra, nota: 'Registrado por ShaddAI — producto nuevo' })
        .select()
        .single()
      if (errorCompra) return { error: 'Error al crear la compra: ' + errorCompra.message }

      // 3. Detalle (el trigger sube el stock de 0 a "cantidad" automáticamente)
      const { error: errorDetalle } = await supabaseAdmin.from('detalle_compras').insert({
        compra_id: compra.id, producto_id: nuevoProd.id, cantidad, costo_unitario,
      })
      if (errorDetalle) return { error: 'Error al registrar el detalle: ' + errorDetalle.message }

      // 4. Egreso en caja (respeta la caja elegida, o divide entre ambas)
      const descripcionEgreso = `Producto nuevo vía ShaddAI — ${nombre}` + (proveedor_nombre ? ` (${proveedor_nombre})` : '')
      if (caja === 'dividido') {
        const montoVentas = Number(monto_caja_ventas) || 0
        const montoAzul = totalCompra - montoVentas
        await supabaseAdmin.from('caja_movimientos').insert([
          { tipo: 'egreso', monto: montoVentas, descripcion: descripcionEgreso + ' (parte)', caja: 'ventas' },
          { tipo: 'egreso', monto: montoAzul, descripcion: descripcionEgreso + ' (parte)', caja: 'azul' },
        ])
      } else {
        await supabaseAdmin.from('caja_movimientos').insert({
          tipo: 'egreso', monto: totalCompra, descripcion: descripcionEgreso, caja: caja === 'ventas' ? 'ventas' : 'azul',
        })
      }

      return {
        exito: true,
        mensaje: `Creado. **${nombre}** — stock ${cantidad}, compra Q${costo_unitario}, venta Q${precio_venta || 0}` +
          (proveedor_nombre ? `. Proveedor: **${proveedor_nombre}**` : '. Sin proveedor asociado') +
          `. Egreso de Q${totalCompra.toFixed(2)} registrado en Caja.`,
      }
    }

    case 'registrar_factura_completa': {
      const {
        items, proveedor_id, proveedor_nombre, confirmado,
        caja = 'azul', monto_caja_ventas,
      } = input

      const nombreCaja = { ventas: 'Caja Ventas', azul: 'Caja Azul', dividido: 'dividido entre ambas cajas' }[caja] || caja

      if (!confirmado) {
        // Buscar cada producto en el inventario (fuzzy) para saber cuáles ya existen
        const itemsAnalizados = []
        for (const item of items) {
          const terminoNormalizado = normalizarUnidades(item.nombre)
          const { data: candidatos } = await supabaseAdmin.rpc('buscar_productos_similares', {
            termino: terminoNormalizado, limite: 1,
          })
          const mejorMatch = candidatos && candidatos[0] && candidatos[0].similitud > 0.35 ? candidatos[0] : null

          itemsAnalizados.push({
            nombre: item.nombre,
            cantidad: item.cantidad,
            costo_unitario: item.costo_unitario,
            existe: !!mejorMatch,
            producto_id: mejorMatch?.id || null,
            stock_actual: mejorMatch?.stock ?? null,
            precio_venta_actual: mejorMatch?.precio_venta ?? null,
            precio_venta_nueva: mejorMatch ? null : Number((item.costo_unitario * 1.3).toFixed(2)), // sugerencia inicial para productos nuevos
          })
        }

        const totalCompra = itemsAnalizados.reduce((s, i) => s + i.cantidad * i.costo_unitario, 0)

        return {
          accion: 'vista_previa_factura',
          items: itemsAnalizados,
          proveedor: proveedor_nombre || 'sin proveedor asociado',
          caja: nombreCaja,
          total_compra: totalCompra,
          instruccion_para_ti: 'Muéstrale al usuario un resumen breve (cuántos productos, cuántos son nuevos) y dile que revise la tarjeta que aparece en el chat para ajustar precios de venta y confirmar todo junto. No preguntes precio por precio en el chat.',
        }
      }

      // ===== CONFIRMADO: crear la compra completa =====
      const totalCompra = items.reduce((s, i) => s + i.cantidad * i.costo_unitario, 0)

      const { data: compra, error: errorCompra } = await supabaseAdmin
        .from('compras')
        .insert({ proveedor_id: proveedor_id || null, total: totalCompra, nota: 'Factura registrada por ShaddAI (foto)' })
        .select()
        .single()
      if (errorCompra) return { error: 'Error al crear la compra: ' + errorCompra.message }

      let creados = 0
      let actualizados = 0

      for (const item of items) {
        let productoId = item.producto_id

        if (!productoId) {
          // Producto nuevo: crearlo con stock 0 (la compra le da el stock real) y su precio de venta
          const { data: nuevoProd, error: errorProd } = await supabaseAdmin
            .from('productos')
            .insert({
              nombre: item.nombre,
              precio_compra: item.costo_unitario,
              precio_venta: item.precio_venta_nueva || 0,
              stock: 0,
              stock_minimo: 5,
            })
            .select()
            .single()
          if (errorProd) return { error: 'Error al crear ' + item.nombre + ': ' + errorProd.message }
          productoId = nuevoProd.id
          creados++
        } else {
          actualizados++
          // Si el usuario ajustó el precio de venta de un producto existente en la tarjeta, aplicarlo
          if (item.precio_venta_nueva) {
            await supabaseAdmin.from('productos').update({ precio_venta: item.precio_venta_nueva }).eq('id', productoId)
          }
        }

        const { error: errorDetalle } = await supabaseAdmin.from('detalle_compras').insert({
          compra_id: compra.id, producto_id: productoId, cantidad: item.cantidad, costo_unitario: item.costo_unitario,
        })
        if (errorDetalle) return { error: 'Error al registrar ' + item.nombre + ': ' + errorDetalle.message }
      }

      // Egreso en caja por el total de la factura completa
      const descripcionEgreso = `Factura registrada por ShaddAI` + (proveedor_nombre ? ` — ${proveedor_nombre}` : '')
      if (caja === 'dividido') {
        const montoVentas = Number(monto_caja_ventas) || 0
        const montoAzul = totalCompra - montoVentas
        await supabaseAdmin.from('caja_movimientos').insert([
          { tipo: 'egreso', monto: montoVentas, descripcion: descripcionEgreso + ' (parte)', caja: 'ventas' },
          { tipo: 'egreso', monto: montoAzul, descripcion: descripcionEgreso + ' (parte)', caja: 'azul' },
        ])
      } else {
        await supabaseAdmin.from('caja_movimientos').insert({
          tipo: 'egreso', monto: totalCompra, descripcion: descripcionEgreso, caja: caja === 'ventas' ? 'ventas' : 'azul',
        })
      }

      return {
        exito: true,
        mensaje: `Factura registrada: **${creados + actualizados} producto(s)** (${creados} nuevo(s), ${actualizados} actualizado(s))` +
          (proveedor_nombre ? `. Proveedor: **${proveedor_nombre}**` : '') +
          `. Egreso de Q${totalCompra.toFixed(2)} registrado en ${nombreCaja}.`,
      }
    }

    case 'buscar_venta_reciente': {
      const { texto_producto, dias_atras = 3 } = input

      const desde = new Date()
      desde.setDate(desde.getDate() - dias_atras)
      desde.setHours(0, 0, 0, 0)

      const { data: ventas, error: errorVentas } = await supabaseAdmin
        .from('ventas')
        .select('id, fecha, total, tipo_pago, anulada, detalle_ventas(cantidad, precio_unitario, productos(nombre), nombre_libre)')
        .eq('anulada', false)
        .gte('fecha', desde.toISOString())
        .order('fecha', { ascending: false })
        .limit(15)

      if (errorVentas) return { error: 'Error al buscar ventas: ' + errorVentas.message }

      let candidatas = (ventas || []).map((v) => ({
        venta_id: v.id,
        fecha: v.fecha,
        total: v.total,
        tipo_pago: v.tipo_pago,
        items: (v.detalle_ventas || []).map((d) => `${d.productos?.nombre || d.nombre_libre || 'Producto'} x${d.cantidad}`).join(', '),
      }))

      if (texto_producto) {
        const termino = texto_producto.toLowerCase()
        candidatas = candidatas.filter((c) => c.items.toLowerCase().includes(termino))
      }

      if (candidatas.length === 0) {
        return { encontradas: 0, mensaje: 'No encontré ninguna venta que coincida en ese rango de fechas.' }
      }

      return { encontradas: candidatas.length, ventas: candidatas }
    }

    case 'anular_venta': {
      const { venta_id, confirmado } = input

      const { data: venta, error: errorVenta } = await supabaseAdmin
        .from('ventas')
        .select('id, fecha, total, tipo_pago, anulada, detalle_ventas(cantidad, precio_unitario, productos(nombre), nombre_libre)')
        .eq('id', venta_id)
        .single()

      if (errorVenta || !venta) return { error: 'No encontré esa venta.' }
      if (venta.anulada) return { error: 'Esa venta ya estaba anulada.' }

      if (!confirmado) {
        const items = (venta.detalle_ventas || []).map(
          (d) => `${d.productos?.nombre || d.nombre_libre || 'Producto'} x${d.cantidad} — Q${(d.cantidad * d.precio_unitario).toFixed(2)}`
        )
        return {
          accion: 'vista_previa_anular_venta',
          venta_id: venta.id,
          fecha: venta.fecha,
          total: venta.total,
          tipo_pago: venta.tipo_pago,
          items,
          instruccion_para_ti: 'Muéstrale al usuario que revise la tarjeta en el chat y confirme ahí — no anules solo porque el usuario lo pidió por texto.',
        }
      }

      const { error: errorAnular } = await supabaseAdmin.rpc('anular_venta_completa', { p_venta_id: venta_id })
      if (errorAnular) return { error: 'Error al anular: ' + errorAnular.message }

      return {
        exito: true,
        mensaje: `Venta anulada — Q${venta.total.toFixed(2)}. Stock restaurado` +
          (venta.tipo_pago === 'contado' ? ' y egreso registrado en Caja.' : '.'),
      }
    }

    default:
      return { error: 'Herramienta no reconocida' }
  }
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function llamarGeminiConReintento(modelo, contents, maxReintentos = 3) {
  for (let i = 0; i <= maxReintentos; i++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents, tools: herramientas, systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] } }),
      }
    )
    const response = await res.json()
    const saturado = response.error?.code === 503
    if (saturado && i < maxReintentos) {
      const espera = 2000 * (i + 1)
      console.log(`Gemini (${modelo}) saturado, reintento ${i + 1} en ${espera}ms...`)
      await esperar(espera)
      continue
    }
    return response
  }
}

export async function POST(request) {
  try {
    const body = await request.json()

    if (body.accionDirecta) {
      const { herramienta, input } = body.accionDirecta
      const resultado = await ejecutarHerramienta(herramienta, { ...input, confirmado: true })
      const respuesta = resultado.mensaje || resultado.error || 'Listo.'
      return NextResponse.json({ respuesta })
    }

    const { mensajes } = body
    const ultimoMensaje = [...mensajes].reverse().find((m) => m.role === 'user')
    const ultimoMensajeUsuario = ultimoMensaje?.content || ''
    const tieneImagen = !!ultimoMensaje?.imagen

    // Si mandó una foto, siempre usar el modelo inteligente (lee mejor imágenes)
    const modeloElegido = tieneImagen ? MODELO_INTELIGENTE : elegirModelo(ultimoMensajeUsuario)
    console.log(`Modelo elegido: ${modeloElegido} — para: "${ultimoMensajeUsuario.slice(0, 60)}"${tieneImagen ? ' (con imagen)' : ''}`)

    let contents = mensajes.map((m) => {
      const parts = [{ text: m.content }]
      if (m.imagen) {
        parts.push({ inline_data: { mime_type: m.imagen.mimeType, data: m.imagen.data } })
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      }
    })

    let respuestaFinal = null
    let accionPendiente = null

    for (let intento = 0; intento < 6; intento++) {
      const response = await llamarGeminiConReintento(modeloElegido, contents)
      console.log('Gemini:', JSON.stringify(response, null, 2))

      if (response.error) {
        console.error('Error Gemini:', response.error)
        if (response.error.code === 503) {
          respuestaFinal = 'Gemini está saturado en este momento. Intenta de nuevo en un par de minutos.'
        }
        break
      }

      if (!response.candidates || response.candidates.length === 0) {
        console.error('Respuesta vacía')
        break
      }

      const parts = response.candidates[0].content?.parts || []
      const llamadasFuncion = parts.filter((p) => p.functionCall)

      if (llamadasFuncion.length > 0) {
        contents.push({ role: 'model', parts })

        const partesRespuesta = []
        for (const fc of llamadasFuncion) {
          const resultado = await ejecutarHerramienta(fc.functionCall.name, fc.functionCall.args || {})

          if (resultado?.accion === 'vista_previa' || resultado?.accion === 'vista_previa_creacion' || resultado?.accion === 'vista_previa_factura' || resultado?.accion === 'vista_previa_anular_venta') {
            accionPendiente = { herramienta: fc.functionCall.name, input: fc.functionCall.args, vistaPrevia: resultado }
          } else {
            accionPendiente = null
          }

          partesRespuesta.push({
            functionResponse: { id: fc.functionCall.id, name: fc.functionCall.name, response: { result: resultado } },
          })
        }
        contents.push({ role: 'user', parts: partesRespuesta })
        continue
      }

      const textos = parts.map((p) => p.text).filter(Boolean)
      if (textos.length > 0) {
        respuestaFinal = textos.join('\n')
        break
      }
    }

    return NextResponse.json({
      respuesta: respuestaFinal || 'No pude completar la consulta, intenta de nuevo.',
      accionPendiente,
      modelo: modeloElegido,
    })
  } catch (error) {
    console.error('Error general:', error)
    return NextResponse.json({ error: error.message || 'Error del servidor' }, { status: 500 })
  }
}
