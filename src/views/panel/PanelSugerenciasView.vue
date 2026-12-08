<script setup>
// Moderación de sugerencias de plantas en el panel (/panel/sugerencias).
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import api, { mensajeError } from '@/services/api'
import { useToast } from '@/composables/useToast'
import Icono from '@/components/Icono.vue'
import BaseModal from '@/components/BaseModal.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import PanelPageHeader from '@/components/panel/PanelPageHeader.vue'
import PanelToolbar from '@/components/panel/PanelToolbar.vue'
import PanelList from '@/components/panel/PanelList.vue'
import StatusBadge from '@/components/panel/StatusBadge.vue'
import PanelSearch from '@/components/panel/PanelSearch.vue'
import PanelSelect from '@/components/panel/PanelSelect.vue'
import PanelIcon from '@/components/panel/PanelIcon.vue'

const router = useRouter()
const toast = useToast()

const POR_PAGINA = 20

const ESTADOS_SUGERENCIA = [
  { value: 'pendiente', label: 'Pendientes' },
  { value: 'aprobada', label: 'Aprobadas' },
  { value: 'rechazada', label: 'Rechazadas' }
]

const TONO_ESTADO = {
  pendiente: 'yellow',
  aprobada: 'green',
  rechazada: 'red'
}

const ETIQUETA_ESTADO = {
  pendiente: 'Pendiente',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada'
}

const sugerencias = ref([])
const cargando = ref(true)
const errorCarga = ref('')
const texto = ref('')
const filtroEstado = ref('pendiente')
const pagina = ref(1)
const rotas = ref(new Set())

const procesandoId = ref(null)
const sugerenciaAprobada = ref(null)

// Modal para rechazar con motivo opcional
const aRechazar = ref(null)
const motivoRechazo = ref('')
const rechazando = ref(false)

// Modal de detalle al hacer clic en una fila
const viendo = ref(null)

function normalizar(s) {
  return (s || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function formatoFecha(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function marcarRota(id) {
  rotas.value = new Set(rotas.value).add(id)
}

async function cargar() {
  cargando.value = true
  errorCarga.value = ''
  try {
    const params = filtroEstado.value ? { estado: filtroEstado.value } : {}
    const { data } = await api.get('/admin/sugerencias', { params })
    sugerencias.value = Array.isArray(data) ? data : []
  } catch (err) {
    errorCarga.value = mensajeError(err, 'No se pudieron cargar las sugerencias.')
  } finally {
    cargando.value = false
  }
}

watch(filtroEstado, () => {
  pagina.value = 1
  cargar()
})

watch(texto, () => {
  pagina.value = 1
})

const sugerenciasFiltradas = computed(() => {
  const q = normalizar(texto.value.trim())
  return sugerencias.value.filter((s) => {
    if (filtroEstado.value && s.estado && s.estado !== filtroEstado.value) return false
    if (!q) return true
    return [s.nombreComun, s.nombreCientifico, s.nombreEstado, s.autor, s.notas].some((c) =>
      normalizar(c).includes(q)
    )
  })
})

function actualizarEnLista(actualizada) {
  const idx = sugerencias.value.findIndex((x) => x.id === actualizada.id)
  if (idx !== -1) {
    sugerencias.value[idx] = actualizada
  }
  if (viendo.value?.id === actualizada.id) {
    viendo.value = actualizada
  }
}

async function aprobar(s) {
  if (procesandoId.value) return
  procesandoId.value = s.id
  try {
    const { data } = await api.put(`/admin/sugerencias/${s.id}`, { accion: 'aprobar' })
    const actualizada = data && data.id ? data : { ...s, estado: 'aprobada' }
    actualizarEnLista(actualizada)
    toast.success(`Sugerencia «${actualizada.nombreComun}» aprobada.`)
    sugerenciaAprobada.value = actualizada
  } catch (err) {
    toast.error(mensajeError(err, 'No se pudo aprobar la sugerencia.'))
  } finally {
    procesandoId.value = null
  }
}

function abrirRechazar(s) {
  aRechazar.value = s
  motivoRechazo.value = ''
}

function cerrarRechazar() {
  if (!rechazando.value) {
    aRechazar.value = null
    motivoRechazo.value = ''
  }
}

async function confirmarRechazar() {
  if (!aRechazar.value || rechazando.value) return
  rechazando.value = true
  try {
    const payload = {
      accion: 'rechazar',
      motivo: motivoRechazo.value.trim() || null
    }
    const { data } = await api.put(`/admin/sugerencias/${aRechazar.value.id}`, payload)
    const actualizada =
      data && data.id ? data : { ...aRechazar.value, estado: 'rechazada', motivo: payload.motivo }
    actualizarEnLista(actualizada)
    toast.success('Sugerencia rechazada.')
    aRechazar.value = null
    motivoRechazo.value = ''
  } catch (err) {
    toast.error(mensajeError(err, 'No se pudo rechazar la sugerencia.'))
  } finally {
    rechazando.value = false
  }
}

function irACrearPlanta(s) {
  if (!s) return
  const query = { nuevo: '1' }
  if (s.nombreComun) query.nombrePlanta = s.nombreComun
  if (s.nombreCientifico) query.nombreCientifico = s.nombreCientifico
  if (s.fotoUrl) query.urlImagen = s.fotoUrl
  if (s.idEstado != null && s.idEstado !== '') query.idEstado = String(s.idEstado)
  if (s.notas) query.descripcion = s.notas
  sugerenciaAprobada.value = null
  viendo.value = null
  router.push({ path: '/panel/plantas', query })
}

onMounted(cargar)
</script>

<template>
  <div>
    <PanelPageHeader title="Sugerencias">
      <template #actions>
        <button type="button" class="boton-panel gris" :disabled="cargando" @click="cargar">
          <PanelIcon name="refresh" :size="16" /> Actualizar
        </button>
      </template>
    </PanelPageHeader>

    <PanelToolbar>
      <PanelSearch v-model="texto" placeholder="Buscar por nombre, estado o autor..." aria-label="Buscar sugerencias" />
      <PanelSelect
        v-model="filtroEstado"
        :options="ESTADOS_SUGERENCIA"
        placeholder="Todas"
        aria-label="Filtrar por estado"
      />
      <button
        v-if="texto || filtroEstado !== 'pendiente'"
        type="button"
        class="boton-panel gris"
        @click="texto = ''; filtroEstado = 'pendiente'"
      >
        Limpiar
      </button>
    </PanelToolbar>

    <div v-if="errorCarga" class="alerta-error" role="alert">
      <strong>Error:</strong> {{ errorCarga }}
      <button type="button" class="enlace" @click="cargar">Reintentar</button>
    </div>

    <PanelList
      v-else
      :items="sugerenciasFiltradas"
      :loading="cargando"
      :page="pagina"
      :page-size="POR_PAGINA"
      item-label="sugerencias"
      :empty-text="
        sugerencias.length
          ? 'Ninguna sugerencia coincide con la búsqueda.'
          : 'No hay sugerencias en este estado.'
      "
      @update:page="pagina = $event"
    >
      <template #row="{ item: s }">
        <div class="fila clicable" @click="viendo = s">
          <img
            v-if="s.fotoUrl && !rotas.has(s.id)"
            :src="s.fotoUrl"
            :alt="s.nombreComun"
            class="fila-miniatura"
            loading="lazy"
            @error="marcarRota(s.id)"
          />
          <span v-else class="fila-miniatura vacia" aria-hidden="true">
            <Icono nombre="brote" :tamano="22" />
          </span>

          <div class="fila-principal">
            <div class="fila-titulo">
              <strong>{{ s.nombreComun }}</strong>
              <em v-if="s.nombreCientifico" class="cientifico">{{ s.nombreCientifico }}</em>
            </div>
            <div class="fila-meta">
              <span><Icono nombre="ubicacion" :tamano="14" /> {{ s.nombreEstado || 'Sin estado' }}</span>
              <span><Icono nombre="usuario" :tamano="14" /> {{ s.autor || 'Anónimo' }}</span>
              <span v-if="s.notas" class="nota-resumen">{{ s.notas }}</span>
              <span v-if="s.motivo && s.estado === 'rechazada'" class="motivo-resumen">
                Motivo: {{ s.motivo }}
              </span>
            </div>
          </div>

          <span class="fila-fecha" title="Fecha de envío">
            <Icono nombre="calendario" :tamano="14" />
            {{ formatoFecha(s.creadaEn) }}
          </span>

          <div class="fila-estado">
            <StatusBadge
              :label="ETIQUETA_ESTADO[s.estado] || s.estado || 'Pendiente'"
              :tone="TONO_ESTADO[s.estado] || 'gray'"
            />
          </div>

          <div class="acciones-fila" @click.stop>
            <template v-if="s.estado === 'pendiente'">
              <button
                type="button"
                class="boton-panel btn-chico"
                :disabled="procesandoId === s.id"
                @click="aprobar(s)"
              >
                <Icono nombre="check" :tamano="14" /> Aprobar
              </button>
              <button
                type="button"
                class="boton-panel gris btn-chico btn-rechazar"
                :disabled="procesandoId === s.id"
                @click="abrirRechazar(s)"
              >
                <Icono nombre="cerrar" :tamano="14" /> Rechazar
              </button>
            </template>
            <button
              v-else-if="s.estado === 'aprobada'"
              type="button"
              class="boton-panel btn-chico"
              @click="irACrearPlanta(s)"
            >
              <Icono nombre="agregar" :tamano="14" /> Crear planta
            </button>
          </div>
        </div>
      </template>
    </PanelList>

    <!-- Modal de detalle de la sugerencia -->
    <BaseModal :show="!!viendo" :title="viendo?.nombreComun || 'Sugerencia'" size="md" @close="viendo = null">
      <div v-if="viendo" class="detalle-sug">
        <img
          v-if="viendo.fotoUrl && !rotas.has(viendo.id)"
          :src="viendo.fotoUrl"
          :alt="viendo.nombreComun"
          class="detalle-foto"
          @error="marcarRota(viendo.id)"
        />
        <div class="detalle-datos">
          <p v-if="viendo.nombreCientifico" class="detalle-linea">
            <strong>Nombre científico:</strong> <em>{{ viendo.nombreCientifico }}</em>
          </p>
          <p class="detalle-linea">
            <strong>Estado:</strong> {{ viendo.nombreEstado || 'Sin estado' }}
          </p>
          <p class="detalle-linea">
            <strong>Autor:</strong> {{ viendo.autor || 'Anónimo' }} · {{ formatoFecha(viendo.creadaEn) }}
          </p>
          <p v-if="viendo.notas" class="detalle-linea">
            <strong>Notas:</strong> {{ viendo.notas }}
          </p>
          <p v-if="viendo.motivo" class="detalle-linea motivo-resumen">
            <strong>Motivo de rechazo:</strong> {{ viendo.motivo }}
          </p>
        </div>
      </div>
      <template #footer>
        <template v-if="viendo?.estado === 'pendiente'">
          <button
            type="button"
            class="boton-panel gris btn-rechazar"
            :disabled="procesandoId === viendo.id"
            @click="abrirRechazar(viendo)"
          >
            <Icono nombre="cerrar" :tamano="15" /> Rechazar
          </button>
          <button
            type="button"
            class="boton-panel"
            :disabled="procesandoId === viendo.id"
            @click="aprobar(viendo)"
          >
            <Icono nombre="check" :tamano="15" /> Aprobar
          </button>
        </template>
        <button
          v-else-if="viendo?.estado === 'aprobada'"
          type="button"
          class="boton-panel"
          @click="irACrearPlanta(viendo)"
        >
          <Icono nombre="agregar" :tamano="15" /> Crear planta
        </button>
        <button type="button" class="boton-panel gris" @click="viendo = null">Cerrar</button>
      </template>
    </BaseModal>

    <!-- Modal para rechazar con motivo opcional -->
    <BaseModal :show="!!aRechazar" title="Rechazar sugerencia" size="sm" @close="cerrarRechazar">
      <form id="form-rechazar" class="form-rechazo" @submit.prevent="confirmarRechazar">
        <p v-if="aRechazar" class="texto-rechazo">
          Se marcará como rechazada la sugerencia <strong>{{ aRechazar.nombreComun }}</strong>.
        </p>
        <div class="grupo-entrada">
          <label for="motivo-rechazo">Motivo (opcional)</label>
          <textarea
            id="motivo-rechazo"
            v-model="motivoRechazo"
            rows="3"
            maxlength="400"
            placeholder="Explica brevemente el motivo del rechazo..."
          ></textarea>
        </div>
      </form>
      <template #footer>
        <button type="button" class="boton-panel gris" :disabled="rechazando" @click="cerrarRechazar">
          Cancelar
        </button>
        <button type="submit" form="form-rechazar" class="boton-panel peligro" :disabled="rechazando">
          {{ rechazando ? 'Rechazando...' : 'Rechazar' }}
        </button>
      </template>
    </BaseModal>

    <!-- Al aprobar, ofrece Crear planta con los datos precargados -->
    <ConfirmModal
      :show="!!sugerenciaAprobada"
      title="Sugerencia aprobada"
      :message="
        sugerenciaAprobada
          ? `«${sugerenciaAprobada.nombreComun}» fue aprobada. ¿Deseas abrir el formulario para crear la planta con estos datos?`
          : ''
      "
      confirm-text="Crear planta"
      cancel-text="Ahora no"
      variant="primary"
      @confirm="irACrearPlanta(sugerenciaAprobada)"
      @cancel="sugerenciaAprobada = null"
    />
  </div>
</template>

<style scoped src="../editor/filas-panel.css"></style>
<style scoped>
.cientifico {
  color: #66736a;
  font-weight: normal;
  font-size: 0.85rem;
}
.nota-resumen {
  color: #4b5a52;
  max-width: 280px;
}
.motivo-resumen {
  color: #b42318;
}
.acciones-fila {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.btn-chico {
  padding: 6px 12px;
  font-size: 0.8rem;
  border-radius: 9px;
}
.btn-rechazar:hover:not(:disabled) {
  color: #c62828;
  border-color: #f5d0cd;
  background: #fdf0f0;
}
.boton-panel.peligro {
  background: #c62828;
  border-color: #c62828;
  color: #fff;
}
.boton-panel.peligro:hover:not(:disabled) {
  background: #b71c1c;
  border-color: #b71c1c;
}

.detalle-sug {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.detalle-foto {
  width: 100%;
  max-height: 260px;
  object-fit: cover;
  border-radius: 12px;
  border: 1px solid #e5e9e6;
}
.detalle-datos {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.detalle-linea {
  margin: 0;
  font-size: 0.9rem;
  color: #1d2b22;
  line-height: 1.45;
}

.texto-rechazo {
  margin: 0 0 12px;
  font-size: 0.9rem;
  color: #33413a;
}
.form-rechazo textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid #d5dcd7;
  border-radius: 10px;
  font-family: inherit;
  font-size: 0.9rem;
  color: #1d2b22;
  resize: vertical;
}
.form-rechazo textarea:focus {
  outline: none;
  border-color: #2b5e3f;
  box-shadow: 0 0 0 3px rgba(43, 94, 63, 0.12);
}
</style>
