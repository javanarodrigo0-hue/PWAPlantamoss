// Tipos de lugar (CONTRATO 9, 9.3 y 9.4): icono, nombre corto, nombre plural (chips) e ilustración propia.
export const TIPOS_LUGAR = {
  parque: { icono: 'arboles', nombre: 'Parque', plural: 'Parques' },
  huerto: { icono: 'huerto', nombre: 'Huerto', plural: 'Huertos' },
  vivero: { icono: 'brote', nombre: 'Vivero', plural: 'Viveros' },
  jardin_botanico: { icono: 'flor', nombre: 'Jardín botánico', plural: 'Jardines botánicos' },
  area_natural: { icono: 'montana', nombre: 'Área natural', plural: 'Áreas naturales' },
  campana: { icono: 'pala', nombre: 'Campaña', plural: 'Campañas' },
  otro: { icono: 'hoja', nombre: 'Otro', plural: 'Otros' }
}

// Orden en que se muestran los chips de filtro.
export const ORDEN_TIPOS = Object.keys(TIPOS_LUGAR)

// Normaliza el tipo que manda la API (tipos desconocidos se tratan como "otro").
export function normalizarTipo(tipo) {
  const clave = String(tipo || '').toLowerCase().trim()
  return TIPOS_LUGAR[clave] ? clave : 'otro'
}

export function infoTipo(tipo) {
  return TIPOS_LUGAR[normalizarTipo(tipo)]
}

// Ilustración propia del tipo en public/img/lugares/{tipo}.svg (respeta la base de Vite).
export function ilustracionTipo(tipo) {
  return `${import.meta.env.BASE_URL || '/'}img/lugares/${normalizarTipo(tipo)}.svg`
}
