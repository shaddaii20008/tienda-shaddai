import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

export async function POST(request) {
  try {
    const body = await request.json()

    // ===== LISTAR USUARIOS =====
    if (body.accion === 'listar') {
      const { data: authData, error: errorAuth } = await supabaseAdmin.auth.admin.listUsers()
      if (errorAuth) return NextResponse.json({ error: errorAuth.message }, { status: 500 })

      const { data: perfiles, error: errorPerfiles } = await supabaseAdmin.from('perfiles').select('*')
      if (errorPerfiles) return NextResponse.json({ error: errorPerfiles.message }, { status: 500 })

      const usuarios = authData.users.map((u) => {
        const perfil = perfiles.find((p) => p.id === u.id)
        return {
          id: u.id,
          email: u.email,
          nombre: perfil?.nombre || u.email,
          rol: perfil?.rol || 'empleado',
          permisos: perfil?.permisos || {},
        }
      })

      return NextResponse.json({ usuarios })
    }

    // ===== CREAR USUARIO NUEVO =====
    if (body.accion === 'crear') {
      const { email, password, nombre, rol, permisos } = body

      const { data: nuevoUsuario, error: errorCrear } = await supabaseAdmin.auth.admin.createUser({
        email, password, email_confirm: true,
      })
      if (errorCrear) return NextResponse.json({ error: errorCrear.message }, { status: 400 })

      const { error: errorPerfil } = await supabaseAdmin.from('perfiles').insert({
        id: nuevoUsuario.user.id, nombre, rol, permisos,
      })
      if (errorPerfil) return NextResponse.json({ error: errorPerfil.message }, { status: 400 })

      return NextResponse.json({ exito: true })
    }

    // ===== ACTUALIZAR PERMISOS / NOMBRE / ROL =====
    if (body.accion === 'actualizar') {
      const { id, nombre, rol, permisos } = body
      const { error } = await supabaseAdmin
        .from('perfiles')
        .update({ nombre, rol, permisos })
        .eq('id', id)
      if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      return NextResponse.json({ exito: true })
    }

    // ===== CAMBIAR CONTRASEÑA DE UN USUARIO (solo dueño, desde el frontend) =====
    if (body.accion === 'cambiarPassword') {
      const { id, password } = body
      if (!password || password.length < 6) {
        return NextResponse.json({ error: 'La contraseña debe tener al menos 6 caracteres' }, { status: 400 })
      }
      const { error } = await supabaseAdmin.auth.admin.updateUserById(id, { password })
      if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      return NextResponse.json({ exito: true })
    }

    // ===== ELIMINAR USUARIO =====
    if (body.accion === 'eliminar') {
      const { id } = body
      const { error } = await supabaseAdmin.auth.admin.deleteUser(id)
      if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      return NextResponse.json({ exito: true })
    }

    return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 })
  } catch (error) {
    console.error('Error en /api/usuarios:', error)
    return NextResponse.json({ error: error.message || 'Error del servidor' }, { status: 500 })
  }
}
