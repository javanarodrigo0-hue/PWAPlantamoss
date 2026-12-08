// Localización (i18n / l10n) de Plantamoss Web.
// Idioma por defecto: español de México (es-MX), con respaldo en inglés (en-US).

export const LOCALE_POR_DEFECTO = 'es-MX'
export const LOCALES_SOPORTADOS = ['es-MX', 'en-US']

const MENSAJES = {
  'es-MX': {
    sinConexion: 'Sin conexión a internet. Algunas funciones no estarán disponibles hasta que vuelva la red.',
    conexionRestablecida: 'Conexión a internet restablecida.',
    verificarCorreo: 'Tu correo aún no está verificado.',
    verificaTuCorreo: 'Verifica tu correo',
    saltarContenido: 'Saltar al contenido',
    errorRed: 'No se pudo conectar con el servidor. Verifica tu conexión o que la API esté en ejecución.'
  },
  'en-US': {
    sinConexion: 'No internet connection. Some features will be unavailable until connectivity is restored.',
    conexionRestablecida: 'Internet connection restored.',
    verificarCorreo: 'Your email is not verified yet.',
    verificaTuCorreo: 'Verify your email',
    saltarContenido: 'Skip to content',
    errorRed: 'Could not connect to the server. Check your connection or ensure the API is running.'
  }
}

let localeActual = LOCALE_POR_DEFECTO

export function resolverLocale(codigo) {
  if (!codigo || typeof codigo !== 'string') return LOCALE_POR_DEFECTO
  const norm = codigo.trim().toLowerCase()
  if (norm.startsWith('en')) return 'en-US'
  if (norm.startsWith('es')) return 'es-MX'
  return LOCALE_POR_DEFECTO
}

export function obtenerLocale() {
  return localeActual
}

export function fijarLocale(codigo) {
  localeActual = resolverLocale(codigo)
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = localeActual
  }
  return localeActual
}

export function t(clave, locale = localeActual) {
  const loc = resolverLocale(locale)
  return MENSAJES[loc]?.[clave] ?? MENSAJES[LOCALE_POR_DEFECTO][clave] ?? clave
}

export function formatearFechaLocalizada(
  iso,
  opciones = { year: 'numeric', month: 'long', day: 'numeric' },
  locale = localeActual
) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(resolverLocale(locale), opciones)
}

export function formatearNumero(valor, locale = localeActual) {
  const n = Number(valor)
  if (!Number.isFinite(n)) return ''
  return new Intl.NumberFormat(resolverLocale(locale)).format(n)
}
