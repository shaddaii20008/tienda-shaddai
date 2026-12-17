'use client'

import { createContext, useContext, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { leerTodo } from '@/lib/leerTodo'

const DatosContext = createContext(null)

export function DatosProvider({ children }) {
  const [productos, setProductos] = useState([])
  const [clientes, setClientes] = useState([])
  const [categorias, setCategorias] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [cargados, setCargados] = useState({})

  async function cargarProductos(forzar = false) {
    if (cargados.productos && !forzar) return
    // Se lee por páginas: Supabase entrega máximo 1000 filas por consulta y, si hay más productos, los demás no aparecerían.
    const { data, error } = await leerTodo(() =>
      supabase.from('productos').select('*, categorias(nombre, icono, color)').eq('activo', true).order('nombre').order('id')
    )
    if (error) return
    setProductos(data || [])
    setCargados((c) => ({ ...c, productos: true }))
  }

  // Los clientes SIEMPRE se vuelven a leer (el saldo cambia con cada venta a crédito o abono; así nunca se ve un saldo viejo).
  async function cargarClientes() {
    const { data } = await supabase.from('clientes_con_saldo').select('*').order('nombre')
    setClientes(data || [])
    setCargados((c) => ({ ...c, clientes: true }))
  }

  async function cargarCategorias(forzar = false) {
    if (cargados.categorias && !forzar) return
    const { data } = await supabase.from('categorias').select('*').is('eliminado_en', null).order('nombre')
    setCategorias(data || [])
    setCargados((c) => ({ ...c, categorias: true }))
  }

  async function cargarProveedores(forzar = false) {
    if (cargados.proveedores && !forzar) return
    const { data } = await supabase.from('proveedores').select('*').order('nombre')
    setProveedores(data || [])
    setCargados((c) => ({ ...c, proveedores: true }))
  }

  return (
    <DatosContext.Provider
      value={{
        productos, cargarProductos,
        clientes, cargarClientes,
        categorias, cargarCategorias,
        proveedores, cargarProveedores,
      }}
    >
      {children}
    </DatosContext.Provider>
  )
}

export function useDatos() {
  const contexto = useContext(DatosContext)
  if (!contexto) throw new Error('useDatos debe usarse dentro de <DatosProvider>')
  return contexto
}
