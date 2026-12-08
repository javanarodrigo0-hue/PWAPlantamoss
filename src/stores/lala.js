import { defineStore } from 'pinia'
import api, { mensajeError } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

// Límites del contrato (sección 9): máx. 20 mensajes y 2000 caracteres por texto.
export const MAX_MENSAJES = 20
export const MAX_TEXTO = 2000

// Arma el historial para la API: últimos 20, empezando por uno del usuario, textos recortados.
function armarHistorial(mensajes) {
  let ultimos = mensajes.slice(-MAX_MENSAJES)
  const inicio = ultimos.findIndex((m) => m.rol === 'usuario')
  ultimos = inicio === -1 ? [] : ultimos.slice(inicio)
  return ultimos.map((m) => ({ rol: m.rol, texto: String(m.texto || '').slice(0, MAX_TEXTO) }))
}

// Redondea una coordenada a 2 decimales (~1 km).
function redondearCoord(valor) {
  return Number(Number(valor).toFixed(2))
}

// Limpia la lista de eventos recibida de la API.
function limpiarEventos(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((ev) => ev && typeof ev === 'object' && String(ev.titulo || '').trim())
    .map((ev) => ({
      titulo: String(ev.titulo || '').trim(),
      tipo: String(ev.tipo || 'otro').toLowerCase().trim() || 'otro',
      fecha: ev.fecha && String(ev.fecha).trim() ? String(ev.fecha).trim() : null,
      lugar: ev.lugar && String(ev.lugar).trim() ? String(ev.lugar).trim() : null,
      descripcion: ev.descripcion ? String(ev.descripcion).trim() : '',
      fuente: ev.fuente ? String(ev.fuente).trim() : '',
      url: ev.url ? String(ev.url).trim() : ''
    }))
}

export const useLalaStore = defineStore('lala', {
  state: () => ({
    abierto: false,
    mensajes: [], // [{ rol: 'usuario' | 'asistente', texto, plantas, eventos }]
    escribiendo: false,
    error: '', // mensaje para mostrar (503, red, etc.)
    agotado: false, // true si la API respondió 429
    mensajeAgotado: '',
    limites: null, // { usados, total } del chat
    ubicacion: null, // { lat, lon } redondeada a 2 decimales (solo en memoria)
    conversacion: 0 // cambia al limpiar: así se ignoran respuestas viejas
  }),
  getters: {
    // Preguntas que le quedan hoy (null si aún no se sabe).
    restantes: (s) => (s.limites ? Math.max(0, Number(s.limites.total || 0) - Number(s.limites.usados || 0)) : null),
    sinPreguntas() {
      return this.agotado || this.restantes === 0
    },
    // Se puede reintentar si el último mensaje es del usuario y no hay respuesta.
    puedeReintentar: (s) => !!s.error && !s.escribiendo && s.mensajes[s.mensajes.length - 1]?.rol === 'usuario'
  },
  actions: {
    abrir() {
      this.abierto = true
      this.cargarLimites()
    },
    cerrar() {
      this.abierto = false
    },

    // Guarda la ubicación redondeada a 2 decimales solo en memoria.
    fijarUbicacion(lat, lon) {
      const nLat = Number(lat)
      const nLon = Number(lon)
      if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return
      this.ubicacion = {
        lat: redondearCoord(nLat),
        lon: redondearCoord(nLon)
      }
    },

    // Desactiva el envío de ubicación en el chat.
    quitarUbicacion() {
      this.ubicacion = null
    },

    // GET /ia/limites: solo nos interesa el del chat.
    async cargarLimites() {
      if (!useAuthStore().isAuth) return
      try {
        const { data } = await api.get('/ia/limites')
        if (data?.chat) {
          this.limites = { usados: Number(data.chat.usados || 0), total: Number(data.chat.total || 0) }
          if (this.restantes > 0) this.agotado = false
        }
      } catch {
        // Silencioso: el contador simplemente no se muestra.
      }
    },

    async enviar(texto) {
      const limpio = String(texto || '').trim().slice(0, MAX_TEXTO)
      if (!limpio || this.escribiendo || this.sinPreguntas) return false
      this.mensajes.push({ rol: 'usuario', texto: limpio, plantas: [], eventos: [] })
      await this.pedirRespuesta()
      return true
    },

    // Vuelve a pedir la respuesta del último mensaje del usuario (tras un error).
    async reintentar() {
      if (!this.puedeReintentar) return
      await this.pedirRespuesta()
    },

    // POST /ia/chat con el historial actual y ubicación opcional.
    async pedirRespuesta() {
      const conversacion = this.conversacion
      this.escribiendo = true
      this.error = ''
      try {
        const cuerpo = { mensajes: armarHistorial(this.mensajes) }
        if (this.ubicacion && Number.isFinite(this.ubicacion.lat) && Number.isFinite(this.ubicacion.lon)) {
          cuerpo.ubicacion = {
            lat: redondearCoord(this.ubicacion.lat),
            lon: redondearCoord(this.ubicacion.lon)
          }
        }
        const { data } = await api.post('/ia/chat', cuerpo, { timeout: 60000 })
        if (conversacion !== this.conversacion) return
        this.mensajes.push({
          rol: 'asistente',
          texto: String(data?.respuesta || ''),
          plantas: Array.isArray(data?.plantas) ? data.plantas.filter((p) => p && p.idPlanta != null) : [],
          eventos: limpiarEventos(data?.eventos)
        })
        if (this.limites) this.limites.usados += 1
      } catch (err) {
        if (conversacion !== this.conversacion) return
        if (err?.response?.status === 429) {
          this.agotado = true
          this.mensajeAgotado = mensajeError(err, 'Ya usaste todas tus preguntas de hoy. Vuelve mañana.')
        } else {
          this.error = mensajeError(err, 'LalaWebsite no pudo responder. Intenta de nuevo.')
        }
      } finally {
        if (conversacion === this.conversacion) this.escribiendo = false
      }
    },

    nuevaConversacion() {
      this.conversacion += 1
      this.mensajes = []
      this.escribiendo = false
      this.error = ''
    },

    // Al cerrar sesión: borra todo lo del usuario anterior.
    limpiar() {
      this.nuevaConversacion()
      this.abierto = false
      this.agotado = false
      this.mensajeAgotado = ''
      this.limites = null
      this.ubicacion = null
    }
  }
})
