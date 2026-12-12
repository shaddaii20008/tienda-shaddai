import { toast } from 'sonner'
import { ShoppingCart, ShoppingBag, Save, AlertTriangle, XCircle, PackageCheck } from 'lucide-react'

// Venta completada (verde, carrito)
export function notificarVenta(mensaje, opciones = {}) {
  toast.success(mensaje, {
    icon: <ShoppingCart size={18} />,
    ...opciones,
  })
}

// Compra / gasto registrado (ámbar-amarillo, bolsa) — dinero que sale
export function notificarCompra(mensaje, opciones = {}) {
  toast.warning(mensaje, {
    icon: <ShoppingBag size={18} />,
    ...opciones,
  })
}

// Guardado genérico (producto, cliente, proveedor, etc. — verde, disquete)
export function notificarGuardado(mensaje, opciones = {}) {
  toast.success(mensaje, {
    icon: <Save size={18} />,
    ...opciones,
  })
}

// Confirmación positiva de inventario/stock (verde, check de paquete)
export function notificarInventario(mensaje, opciones = {}) {
  toast.success(mensaje, {
    icon: <PackageCheck size={18} />,
    ...opciones,
  })
}

// Error (rojo, X)
export function notificarError(mensaje, opciones = {}) {
  toast.error(mensaje, {
    icon: <XCircle size={18} />,
    ...opciones,
  })
}

// Alerta / advertencia (ámbar, triángulo) — para cosas que requieren atención pero no son error
export function notificarAlerta(mensaje, opciones = {}) {
  toast.warning(mensaje, {
    icon: <AlertTriangle size={18} />,
    ...opciones,
  })
}
