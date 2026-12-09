<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import api, { mensajeError } from '@/services/api'
import BaseModal from '@/components/BaseModal.vue'
import Icono from '@/components/Icono.vue'
import PlantaImagen from '@/components/PlantaImagen.vue'
import PanelSelect from '@/components/panel/PanelSelect.vue'
import { CLIMAS, LUCES, etiquetaClima, etiquetaLuz, normalizar } from '@/utils/plantas'

const props = defineProps({
  show: { type: Boolean, default: false }
})

const emit = defineEmits(['close', 'ver-planta'])
const router = useRouter()

const paso = ref(1) // 1: Estado, 2: Clima, 3: Luz, 4: Resultados
const cargando = ref(false)
const error = ref('')
const plantas = ref([])
const estados = ref([])

const respuestas = ref({
  estado: '',
  clima: '',
  luz: ''
})

const descClima = {
  tropical: 'Cálido y húmedo la mayor parte del año.',
  arido: 'Seco, soleado y con pocas lluvias.',
  templado: 'Fresco y equilibrado, sin extremos fuertes.',
  frio: 'Temperaturas bajas o zonas de montaña.'
}

const descLuz = {
  sol_directo: 'Patio, jardín o balcón con varias horas de sol.',
  sombra_parcial: 'Ventana luminosa o terraza con luz filtrada.',
  sombra: 'Interior con poca luz natural directa.'
}

const opcEstados = computed(() => [
  { value: '', label: 'Cualquier estado de México' },
  ...estados.value.map((e) => ({
    value: String(e.idEstado),
    label: e.nombreEstado
  }))
])

const estadoSeleccionado = computed(() =>
  estados.value.find((e) => String(e.idEstado) === respuestas.value.estado) || null
)

async function cargarDatos() {
  if (plantas.value.length && estados.value.length) return
  cargando.value = true
  error.value = ''
  try {
    const [resPlantas, resEstados] = await Promise.all([
      api.get('/plantas'),
      api.get('/estados')
    ])
    plantas.value = Array.isArray(resPlantas.data) ? resPlantas.data : []
    estados.value = Array.isArray(resEstados.data) ? resEstados.data : []
  } catch (err) {
    error.value = mensajeError(err, 'No pudimos cargar el catálogo de plantas.')
  } finally {
    cargando.value = false
  }
}

watch(
  () => props.show,
  (abierto) => {
    if (abierto) {
      cargarDatos()
    }
  }
)

const puedeAvanzar = computed(() => {
  if (paso.value === 1) return true // Estado es opcional
  if (paso.value === 2) return Boolean(respuestas.value.clima)
  if (paso.value === 3) return Boolean(respuestas.value.luz)
  return false
})

const tituloModal = computed(() => {
  if (paso.value === 4) return 'Tus plantas ideales'
  return `Descubre tu planta ideal (${paso.value}/3)`
})

const recomendaciones = computed(() => {
  if (!plantas.value.length) return []

  const nombreEstSel = estadoSeleccionado.value
    ? normalizar(estadoSeleccionado.value.nombreEstado)
    : ''
  const maxPuntos = (respuestas.value.estado ? 3 : 0) + 2 + 2

  return plantas.value
    .map((p) => {
      let puntos = 0
      const coincidencias = []

      if (respuestas.value.estado) {
        const coincideId = p.idEstado != null && String(p.idEstado) === respuestas.value.estado
        const coincideNombre = nombreEstSel && normalizar(p.nombreEstado) === nombreEstSel
        if (coincideId || coincideNombre) {
          puntos += 3
          coincidencias.push('Nativa de tu estado')
        }
      }

      if (respuestas.value.clima && p.tipoClima === respuestas.value.clima) {
        puntos += 2
        coincidencias.push('Clima ideal')
      }

      if (respuestas.value.luz && p.luzSol === respuestas.value.luz) {
        puntos += 2
        coincidencias.push('Luz adecuada')
      }

      const ratio = maxPuntos > 0 ? puntos / maxPuntos : 0
      let etiquetaMatch = 'Buena alternativa'
      if (ratio >= 0.99) etiquetaMatch = 'Coincidencia perfecta'
      else if (ratio >= 0.65) etiquetaMatch = 'Muy compatible'

      return { planta: p, puntos, coincidencias, etiquetaMatch }
    })
    .sort((a, b) => {
      if (b.puntos !== a.puntos) return b.puntos - a.puntos
      return (b.planta.vistas || 0) - (a.planta.vistas || 0)
    })
    .slice(0, 3)
})

function siguiente() {
  if (paso.value < 4 && puedeAvanzar.value) paso.value++
}

function anterior() {
  if (paso.value > 1) paso.value--
}

function reiniciar() {
  respuestas.value = { estado: '', clima: '', luz: '' }
  paso.value = 1
}

function cerrar() {
  emit('close')
}

function abrirDetalle(planta) {
  emit('ver-planta', planta)
}

function irAlCatalogo() {
  const query = {}
  if (respuestas.value.estado) query.estado = respuestas.value.estado
  if (respuestas.value.clima) query.clima = respuestas.value.clima
  if (respuestas.value.luz) query.luz = respuestas.value.luz
  emit('close')
  router.push({ path: '/catalogo', query })
}
</script>

<template>
  <BaseModal :show="show" :title="tituloModal" size="lg" @close="cerrar">
    <!-- Barra de progreso -->
    <div v-if="paso < 4" class="progreso" aria-hidden="true">
      <div class="progreso-barra" :style="{ width: `${(paso / 3) * 100}%` }"></div>
    </div>

    <!-- Estado cargando / error -->
    <div v-if="cargando" class="estado-centro">
      <p>Preparando el catálogo de flora mexicana...</p>
    </div>

    <div v-else-if="error" class="estado-centro">
      <Icono nombre="alerta" :tamano="28" />
      <p>{{ error }}</p>
      <button type="button" class="btn-secundario" @click="cargarDatos">Reintentar</button>
    </div>

    <!-- Paso 1: Estado -->
    <div v-else-if="paso === 1" class="paso-contenido">
      <h3 class="pregunta">¿En qué estado de México vives?</h3>
      <p class="subtitulo">
        Así podemos priorizar flora nativa de tu región. Si prefieres ver de todo el país, puedes dejarlo libre.
      </p>
      <div class="campo-estado">
        <PanelSelect
          :model-value="respuestas.estado"
          :options="opcEstados"
          placeholder="Cualquier estado de México"
          aria-label="Selecciona tu estado"
          @update:model-value="respuestas.estado = $event"
        />
      </div>
    </div>

    <!-- Paso 2: Clima -->
    <div v-else-if="paso === 2" class="paso-contenido">
      <h3 class="pregunta">¿Cómo es el clima de tu zona?</h3>
      <p class="subtitulo">Elige el clima que mejor describa dónde estará tu planta.</p>
      <div class="grid-opciones">
        <button
          v-for="c in CLIMAS"
          :key="c.valor"
          type="button"
          class="opcion-card"
          :class="{ activa: respuestas.clima === c.valor }"
          @click="respuestas.clima = c.valor"
        >
          <span class="opcion-icono"><Icono :nombre="c.icono" :tamano="22" /></span>
          <div class="opcion-texto">
            <strong>{{ c.etiqueta }}</strong>
            <span>{{ descClima[c.valor] }}</span>
          </div>
        </button>
      </div>
    </div>

    <!-- Paso 3: Luz -->
    <div v-else-if="paso === 3" class="paso-contenido">
      <h3 class="pregunta">¿Cuánta luz recibe tu espacio?</h3>
      <p class="subtitulo">Último paso para encontrar las especies que mejor se adaptan.</p>
      <div class="grid-opciones">
        <button
          v-for="l in LUCES"
          :key="l.valor"
          type="button"
          class="opcion-card"
          :class="{ activa: respuestas.luz === l.valor }"
          @click="respuestas.luz = l.valor"
        >
          <span class="opcion-icono"><Icono :nombre="l.icono" :tamano="22" /></span>
          <div class="opcion-texto">
            <strong>{{ l.etiqueta }}</strong>
            <span>{{ descLuz[l.valor] }}</span>
          </div>
        </button>
      </div>
    </div>

    <!-- Paso 4: Resultados -->
    <div v-else class="paso-contenido">
      <p class="subtitulo">
        Con base en tus respuestas, estas son las <strong>3 mejores opciones</strong> para ti:
      </p>

      <div class="grid-resultados">
        <article v-for="item in recomendaciones" :key="item.planta.idPlanta" class="resultado-card">
          <div class="resultado-img-wrap">
            <PlantaImagen :src="item.planta.urlImagen" :alt="item.planta.nombrePlanta" />
            <span class="badge-match">
              <Icono nombre="destello" :tamano="12" /> {{ item.etiquetaMatch }}
            </span>
          </div>

          <div class="resultado-cuerpo">
            <h4 class="resultado-nombre">{{ item.planta.nombrePlanta }}</h4>
            <p v-if="item.planta.nombreCientifico" class="resultado-cientifico">
              <em>{{ item.planta.nombreCientifico }}</em>
            </p>
            <p v-if="item.planta.nombreEstado" class="resultado-estado">
              <Icono nombre="ubicacion" :tamano="13" /> {{ item.planta.nombreEstado }}
            </p>

            <div class="resultado-chips">
              <span v-if="etiquetaClima(item.planta.tipoClima)" class="chip-mini">
                <Icono :nombre="etiquetaClima(item.planta.tipoClima).icono" :tamano="12" />
                {{ etiquetaClima(item.planta.tipoClima).etiqueta }}
              </span>
              <span v-if="etiquetaLuz(item.planta.luzSol)" class="chip-mini">
                <Icono :nombre="etiquetaLuz(item.planta.luzSol).icono" :tamano="12" />
                {{ etiquetaLuz(item.planta.luzSol).etiqueta }}
              </span>
            </div>

            <button type="button" class="btn-primario btn-full" @click="abrirDetalle(item.planta)">
              Ver cuidados
            </button>
          </div>
        </article>
      </div>
    </div>

    <!-- Footer con navegación -->
    <template #footer>
      <div class="footer-acciones">
        <template v-if="paso < 4">
          <button v-if="paso > 1" type="button" class="btn-secundario" @click="anterior">
            Atrás
          </button>
          <span v-else></span>
          <button
            type="button"
            class="btn-primario"
            :disabled="!puedeAvanzar || cargando"
            @click="siguiente"
          >
            {{ paso === 3 ? 'Ver recomendaciones' : 'Siguiente' }}
          </button>
        </template>

        <template v-else>
          <button type="button" class="btn-secundario" @click="reiniciar">
            Volver a intentar
          </button>
          <button type="button" class="btn-primario" @click="irAlCatalogo">
            Ver todas en el catálogo
          </button>
        </template>
      </div>
    </template>
  </BaseModal>
</template>

<style scoped>
.progreso {
  height: 6px;
  background: #e8eeea;
  border-radius: 999px;
  overflow: hidden;
  margin-bottom: 18px;
}
.progreso-barra {
  height: 100%;
  background: #2b5e3f;
  border-radius: 999px;
  transition: width 0.25s ease;
}

.estado-centro {
  text-align: center;
  padding: 28px 12px;
  color: #66736a;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.paso-contenido {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.pregunta {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 800;
  color: #1d2b22;
}
.subtitulo {
  margin: 0 0 6px;
  font-size: 0.9rem;
  color: #66736a;
  line-height: 1.45;
}
.campo-estado {
  margin: 6px 0 12px;
}

.grid-opciones {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
}
.opcion-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  text-align: left;
  padding: 14px;
  border-radius: 12px;
  border: 1.5px solid #e5e9e6;
  background: #fff;
  cursor: pointer;
  font-family: inherit;
  transition: border-color 0.2s, background 0.2s, transform 0.15s;
}
.opcion-card:hover {
  border-color: #9cb8a6;
  transform: translateY(-1px);
}
.opcion-card.activa {
  border-color: #2b5e3f;
  background: #f1f8f3;
}
.opcion-icono {
  flex: 0 0 40px;
  height: 40px;
  border-radius: 10px;
  background: #f1f4f2;
  color: #2b5e3f;
  display: flex;
  align-items: center;
  justify-content: center;
}
.opcion-card.activa .opcion-icono {
  background: #2b5e3f;
  color: #fff;
}
.opcion-texto {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.opcion-texto strong {
  font-size: 0.95rem;
  color: #1d2b22;
}
.opcion-texto span {
  font-size: 0.8rem;
  color: #66736a;
  line-height: 1.35;
}

.grid-resultados {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 14px;
  margin-top: 4px;
}
.resultado-card {
  display: flex;
  flex-direction: column;
  border: 1px solid #e5e9e6;
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
}
.resultado-img-wrap {
  position: relative;
}
.resultado-img-wrap :deep(.planta-imagen) {
  height: 140px;
}
.badge-match {
  position: absolute;
  top: 8px;
  left: 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: rgba(43, 94, 63, 0.92);
  color: #fff;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 4px 9px;
  border-radius: 999px;
}
.resultado-cuerpo {
  padding: 12px;
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 6px;
}
.resultado-nombre {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 700;
  color: #1d2b22;
}
.resultado-cientifico {
  margin: -2px 0 0;
  font-size: 0.78rem;
  color: #66736a;
}
.resultado-estado {
  margin: 0;
  font-size: 0.78rem;
  color: #2b5e3f;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.resultado-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 4px 0 8px;
  flex: 1;
  align-content: flex-start;
}
.chip-mini {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #f1f4f2;
  color: #1d2b22;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 999px;
}

.footer-acciones {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.btn-primario {
  background: #2b5e3f;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 9px 16px;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  transition: background 0.2s;
}
.btn-primario:hover:not(:disabled) {
  background: #234d34;
}
.btn-primario:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-secundario {
  background: #fff;
  color: #1d2b22;
  border: 1px solid #d7ded9;
  border-radius: 8px;
  padding: 9px 16px;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}
.btn-secundario:hover {
  background: #f2f4f3;
}
.btn-full {
  width: 100%;
}
</style>