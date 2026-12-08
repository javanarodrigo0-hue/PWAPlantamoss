import { defineStore } from 'pinia'

// Ubicación del usuario compartida entre Inicio ("Lugares cerca de ti") y el chat de LalaWebsite.
// Las coordenadas se redondean a 2 decimales (~1 km) y solo viven en memoria.
// En sessionStorage solo se recuerda si ya se preguntó y qué respondió el usuario (nunca las coordenadas).
const CLAVE_RESPUESTA = 'pm_ubicacion_respuesta' // 'concedida' | 'denegada' | 'no_soportada'

function redondear(valor) {
  return Number(Number(valor).toFixed(2))
}

function leerRespuesta() {
  try {
    const v = sessionStorage.getItem(CLAVE_RESPUESTA)
    return ['concedida', 'denegada', 'no_soportada'].includes(v) ? v : null
  } catch {
    return null
  }
}

function guardarRespuesta(valor) {
  try {
    if (valor) sessionStorage.setItem(CLAVE_RESPUESTA, valor)
    else sessionStorage.removeItem(CLAVE_RESPUESTA)
  } catch {
    // almacenamiento no disponible
  }
}

let pendiente = null // promesa en curso: si Inicio y el chat piden a la vez, se pide una sola vez

export const useUbicacionStore = defineStore('ubicacion', {
  state: () => ({
    coords: null, // { lat, lon } redondeada
    estado: leerRespuesta() || 'sin_pedir' // 'sin_pedir' | 'pidiendo' | 'concedida' | 'denegada' | 'no_soportada'
  }),
  getters: {
    yaSePregunto: (s) => s.estado !== 'sin_pedir' && s.estado !== 'pidiendo',
    soportada: () => typeof navigator !== 'undefined' && !!navigator.geolocation
  },
  actions: {
    fijar(lat, lon) {
      const nLat = Number(lat)
      const nLon = Number(lon)
      if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return
      this.coords = { lat: redondear(nLat), lon: redondear(nLon) }
      this.estado = 'concedida'
      guardarRespuesta('concedida')
    },

    // Devuelve { lat, lon } o null. Si ya hay coordenadas en memoria no vuelve a preguntar.
    obtener() {
      if (this.coords) return Promise.resolve(this.coords)
      if (pendiente) return pendiente
      if (!this.soportada) {
        this.estado = 'no_soportada'
        guardarRespuesta('no_soportada')
        return Promise.resolve(null)
      }
      this.estado = 'pidiendo'
      pendiente = new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            this.fijar(pos.coords.latitude, pos.coords.longitude)
            resolve(this.coords)
          },
          () => {
            this.estado = 'denegada'
            guardarRespuesta('denegada')
            resolve(null)
          },
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }
        )
      }).finally(() => {
        pendiente = null
      })
      return pendiente
    },

    // Al cerrar sesión: olvida la ubicación y la respuesta de esta sesión.
    limpiar() {
      this.coords = null
      this.estado = 'sin_pedir'
      guardarRespuesta(null)
    }
  }
})
