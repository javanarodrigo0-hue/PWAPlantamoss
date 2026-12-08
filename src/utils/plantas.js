// Utilidades compartidas para datos de plantas / estados.

export const CLIMAS = [
  { valor: 'tropical', etiqueta: 'Tropical', icono: 'tropical' },
  { valor: 'arido', etiqueta: 'Árido', icono: 'arido' },
  { valor: 'templado', etiqueta: 'Templado', icono: 'templado' },
  { valor: 'frio', etiqueta: 'Frío', icono: 'frio' }
]

export const LUCES = [
  { valor: 'sol_directo', etiqueta: 'Sol Directo', icono: 'sol' },
  { valor: 'sombra_parcial', etiqueta: 'Sombra Parcial', icono: 'sombraParcial' },
  { valor: 'sombra', etiqueta: 'Sombra', icono: 'sombra' }
]

export function etiquetaClima(v) {
  return CLIMAS.find((c) => c.valor === v) || null
}
export function etiquetaLuz(v) {
  return LUCES.find((l) => l.valor === v) || null
}

/** Minúsculas y sin acentos, para comparar nombres de estados. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

/** Códigos de ícono de OpenWeather → nombre de <Icono> (lucide). */
export const ICONO_CLIMA = {
  '01d': 'sol', '01n': 'luna',
  '02d': 'sombraParcial', '02n': 'nubeLuna',
  '03d': 'nube', '03n': 'nube',
  '04d': 'nubes', '04n': 'nubes',
  '09d': 'llovizna', '09n': 'llovizna',
  '10d': 'lluvia', '10n': 'lluvia',
  '11d': 'tormenta', '11n': 'tormenta',
  '13d': 'nieve', '13n': 'nieve',
  '50d': 'niebla', '50n': 'niebla'
}
export function iconoClima(icono) {
  return ICONO_CLIMA[icono] || 'temperatura'
}

/** Solo permite URLs http(s) o rutas relativas al sitio (evita javascript: etc.). */
export function urlSegura(url) {
  if (!url || typeof url !== 'string') return ''
  const u = url.trim()
  if (u.startsWith('/') && !u.startsWith('//')) return u
  try {
    const p = new URL(u)
    return p.protocol === 'http:' || p.protocol === 'https:' ? p.href : ''
  } catch {
    return ''
  }
}

// Anchos que Wikimedia ya tiene generados en caché (los demás tardan o devuelven 429)
const ANCHOS_WIKIMEDIA = [120, 250, 330, 500, 960, 1280]

/**
 * Para fotos de Wikimedia devuelve una miniatura del ancho pedido en lugar del
 * original (que puede pesar varios MB). Otras URLs se devuelven sin cambios.
 */
export function miniatura(url, ancho = 330) {
  const u = urlSegura(url)
  if (!u || !/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(u)) return u
  const w = ANCHOS_WIKIMEDIA.find((a) => a >= ancho) || 1280
  // Ya es miniatura: .../thumb/a/ab/Nombre.jpg/600px-Nombre.jpg
  if (u.includes('/commons/thumb/')) return u.replace(/\/\d+px-([^/]+)$/, `/${w}px-$1`)
  // Original: .../commons/a/ab/Nombre.jpg (solo formatos que Wikimedia escala directo)
  const m = u.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+\.(?:jpe?g|png|webp))$/i)
  if (!m) return u
  return `${m[1]}/thumb/${m[2]}/${m[3]}/${m[4]}/${w}px-${m[4]}`
}

export function formatearFecha(iso, opciones = { year: 'numeric', month: 'long', day: 'numeric' }) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('es-MX', opciones)
}
