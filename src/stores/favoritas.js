
import { defineStore } from 'pinia'

export const useFavoritasStore = defineStore('favoritas', {
  state: () => ({
    plantas: [],
    usuarioActual: null
  }),

  actions: {
    inicializar(usuario) {
      const identificador = usuario?.id ?? usuario?.email

      if (!identificador) {
        this.plantas = []
        this.usuarioActual = null
        return
      }

      const clave = `pm_favoritas_${identificador}`

      if (this.usuarioActual === clave) return

      this.usuarioActual = clave

      try {
        this.plantas = JSON.parse(
          localStorage.getItem(clave) || '[]'
        )
      } catch {
        this.plantas = []
      }
    },

    guardar() {
      if (!this.usuarioActual) return

      localStorage.setItem(
        this.usuarioActual,
        JSON.stringify(this.plantas)
      )
    },

    esFavorita(idPlanta) {
      return this.plantas.some(
        p => String(p.idPlanta) === String(idPlanta)
      )
    },

    toggle(planta) {
      if (this.esFavorita(planta.idPlanta)) {
        this.plantas = this.plantas.filter(
          p => String(p.idPlanta) !== String(planta.idPlanta)
        )
      } else {
        this.plantas.push({ ...planta })
      }

      this.guardar()
    },

    quitar(idPlanta) {
      this.plantas = this.plantas.filter(
        p => String(p.idPlanta) !== String(idPlanta)
      )

      this.guardar()
    }
  }
})
