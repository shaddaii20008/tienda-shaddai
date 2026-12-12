import {
  ShoppingBag, Milk, CupSoda, Beer, Wine, Candy, Cookie, IceCream, Egg, Fish,
  Beef, Drumstick, Carrot, Apple, Banana, Cherry, Wheat, Croissant, Coffee,
  Sparkles, SprayCan, Droplet, Pill, PawPrint, Baby, Cigarette, Package, Popcorn,
  Sandwich, Salad,
} from 'lucide-react'

// Banco de íconos pensados para una tienda de barrio — se eligen al crear una categoría
export const ICONOS_CATEGORIA = {
  ShoppingBag, Milk, CupSoda, Beer, Wine, Candy, Cookie, IceCream, Egg, Fish,
  Beef, Drumstick, Carrot, Apple, Banana, Cherry, Wheat, Croissant, Coffee,
  Sparkles, SprayCan, Droplet, Pill, PawPrint, Baby, Cigarette, Package, Popcorn,
  Sandwich, Salad,
}

// Paleta de colores bien distinguibles entre sí y del verde de la marca
export const COLORES_CATEGORIA = [
  '#EF4444', '#F97316', '#F59E0B', '#EAB308', '#22C55E', '#14B8A6',
  '#06B6D4', '#3B82F6', '#6366F1', '#A855F7', '#EC4899', '#78716C',
]

export function IconoCategoria({ nombre, size = 16, className = '', style }) {
  const Icono = ICONOS_CATEGORIA[nombre] || ShoppingBag
  return <Icono size={size} className={className} style={style} />
}
