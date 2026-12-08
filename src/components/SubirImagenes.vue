<script setup>
// Selector y subida de imágenes a POST /archivos (JPG, PNG, WEBP hasta 5 MB).
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import api, { mensajeError } from '@/services/api'
import Icono from '@/components/Icono.vue'

const MAX_BYTES = 5 * 1024 * 1024
const TIPOS_PERMITIDOS = new Set(['image/jpeg', 'image/png', 'image/webp'])
const EXT_PERMITIDAS = /\.(jpe?g|png|webp)$/i

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  tipo: { type: String, required: true },
  maximo: { type: Number, default: 1 },
  disabled: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue', 'subiendo'])

const inputArchivo = ref(null)
const arrastrando = ref(false)
const enSubida = ref([])
const error = ref('')
const rotas = ref({})

let secuencia = 0

const urls = computed(() =>
  Array.isArray(props.modelValue) ? props.modelValue.filter((u) => typeof u === 'string' && u.trim()) : []
)

// Copia local sincronizada para no perder URLs en subidas simultáneas
let listaActual = [...urls.value]
watch(
  urls,
  (nuevas) => {
    listaActual = [...nuevas]
  },
  { deep: true }
)

const totalOcupado = computed(() => urls.value.length + enSubida.value.length)
const puedeAgregar = computed(() => !props.disabled && totalOcupado.value < props.maximo)

function emitirLista(nueva) {
  listaActual = [...nueva]
  emit('update:modelValue', [...nueva])
}

function abrirSelector() {
  if (!puedeAgregar.value) return
  inputArchivo.value?.click()
}

function validarArchivo(archivo) {
  const tipoOk = TIPOS_PERMITIDOS.has(archivo.type) || EXT_PERMITIDAS.test(archivo.name || '')
  if (!tipoOk) return 'Formato no permitido. Usa imágenes JPG, PNG o WEBP.'
  if (archivo.size > MAX_BYTES) return 'La imagen supera el límite de 5 MB.'
  return ''
}

async function subirArchivo(archivo, item) {
  const fd = new FormData()
  fd.append('archivo', archivo)
  fd.append('tipo', props.tipo)
  try {
    const { data } = await api.post('/archivos', fd)
    if (data?.url) {
      emitirLista([...listaActual, data.url])
    } else {
      error.value = 'La respuesta del servidor no incluyó la URL de la imagen.'
    }
  } catch (err) {
    error.value = mensajeError(err, 'No se pudo subir la imagen.')
  } finally {
    URL.revokeObjectURL(item.preview)
    enSubida.value = enSubida.value.filter((x) => x.id !== item.id)
    emit('subiendo', enSubida.value.length > 0)
  }
}

function procesarArchivos(fileList) {
  if (props.disabled) return
  const seleccionados = Array.from(fileList || [])
  if (!seleccionados.length) return
  error.value = ''

  const disponibles = props.maximo - (listaActual.length + enSubida.value.length)
  if (disponibles <= 0) {
    error.value =
      props.maximo === 1
        ? 'Quita la imagen actual para subir una nueva.'
        : `Máximo ${props.maximo} imágenes permitidas.`
    return
  }

  let lote = seleccionados
  if (seleccionados.length > disponibles) {
    error.value = `Solo se pueden agregar ${disponibles} imagen(es) más (máximo ${props.maximo}).`
    lote = seleccionados.slice(0, disponibles)
  }

  for (const archivo of lote) {
    const msg = validarArchivo(archivo)
    if (msg) {
      error.value = msg
      continue
    }
    const item = {
      id: ++secuencia,
      nombre: archivo.name,
      preview: URL.createObjectURL(archivo)
    }
    enSubida.value.push(item)
    emit('subiendo', true)
    subirArchivo(archivo, item)
  }
}

function alElegir(e) {
  procesarArchivos(e.target.files)
  e.target.value = ''
}

function alSoltar(e) {
  arrastrando.value = false
  if (!puedeAgregar.value) return
  procesarArchivos(e.dataTransfer?.files)
}

function quitar(indice) {
  if (props.disabled) return
  const urlQuitada = listaActual[indice]
  if (urlQuitada) delete rotas.value[urlQuitada]
  const copia = [...listaActual]
  copia.splice(indice, 1)
  emitirLista(copia)
}

function mover(indice, direccion) {
  if (props.disabled) return
  const destino = indice + direccion
  if (destino < 0 || destino >= listaActual.length) return
  const copia = [...listaActual]
  const [elem] = copia.splice(indice, 1)
  copia.splice(destino, 0, elem)
  emitirLista(copia)
}

onBeforeUnmount(() => {
  for (const item of enSubida.value) {
    URL.revokeObjectURL(item.preview)
  }
})
</script>

<template>
  <div class="subir-imagenes">
    <input
      ref="inputArchivo"
      type="file"
      class="input-oculto"
      accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
      :multiple="maximo > 1"
      :disabled="!puedeAgregar"
      @change="alElegir"
    />

    <!-- Zona para arrastrar o elegir -->
    <div
      v-if="puedeAgregar"
      class="zona-drop"
      :class="{ arrastrando }"
      role="button"
      tabindex="0"
      :aria-label="maximo > 1 ? 'Arrastra imágenes aquí o haz clic para seleccionar' : 'Arrastra una imagen aquí o haz clic para seleccionar'"
      @click="abrirSelector"
      @keydown.enter.prevent="abrirSelector"
      @keydown.space.prevent="abrirSelector"
      @dragenter.prevent="arrastrando = true"
      @dragover.prevent="arrastrando = true"
      @dragleave.prevent="arrastrando = false"
      @drop.prevent="alSoltar"
    >
      <span class="zona-icono"><Icono nombre="cargar" :tamano="24" /></span>
      <span class="zona-titulo">Arrastra {{ maximo > 1 ? 'tus imágenes' : 'tu imagen' }} aquí o haz clic para elegir</span>
      <small class="zona-ayuda">
        JPG, PNG o WEBP · Máx. 5 MB
        <template v-if="maximo > 1"> · {{ urls.length }}/{{ maximo }}</template>
      </small>
    </div>

    <!-- Error de validación o de la API -->
    <p v-if="error" class="subir-error" role="alert">
      <Icono nombre="alerta" :tamano="15" />
      <span>{{ error }}</span>
    </p>

    <!-- Lista de miniaturas y subidas en progreso -->
    <div v-if="urls.length || enSubida.length" class="rejilla-previas" :class="{ unica: maximo === 1 }">
      <div v-for="(url, i) in urls" :key="`${url}-${i}`" class="tarjeta-previa">
        <div class="marco-img">
          <img
            v-if="!rotas[url]"
            :src="url"
            :alt="`Imagen ${i + 1}`"
            @error="rotas[url] = true"
          />
          <div v-else class="img-rota">
            <Icono nombre="sinImagen" :tamano="22" />
            <span>Sin vista previa</span>
          </div>

          <span v-if="maximo > 1 && i === 0" class="etiqueta-principal">Principal</span>

          <button
            v-if="!disabled"
            type="button"
            class="btn-quitar"
            :aria-label="`Quitar imagen ${i + 1}`"
            title="Quitar imagen"
            @click="quitar(i)"
          >
            <Icono nombre="cerrar" :tamano="14" />
          </button>
        </div>

        <div v-if="maximo > 1 && urls.length > 1 && !disabled" class="acciones-orden">
          <button
            type="button"
            class="btn-orden"
            :disabled="i === 0"
            :aria-label="`Mover imagen ${i + 1} a la izquierda`"
            title="Mover antes"
            @click="mover(i, -1)"
          >
            <Icono nombre="chevronIzquierda" :tamano="14" />
          </button>
          <span class="pos-num">{{ i + 1 }}/{{ urls.length }}</span>
          <button
            type="button"
            class="btn-orden"
            :disabled="i === urls.length - 1"
            :aria-label="`Mover imagen ${i + 1} a la derecha`"
            title="Mover después"
            @click="mover(i, 1)"
          >
            <Icono nombre="chevronDerecha" :tamano="14" />
          </button>
        </div>
      </div>

      <!-- Indicadores de carga por imagen -->
      <div v-for="item in enSubida" :key="`sub-${item.id}`" class="tarjeta-previa subiendo">
        <div class="marco-img">
          <img :src="item.preview" :alt="item.nombre" />
          <div class="capa-carga" role="status" aria-live="polite">
            <span class="spinner" aria-hidden="true"></span>
            <span>Subiendo...</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.subir-imagenes {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.input-oculto {
  display: none;
}

.zona-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 20px 16px;
  border: 1.5px dashed #c7d0ca;
  border-radius: 10px;
  background: #f9fbfa;
  color: #1d2b22;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.zona-drop:hover,
.zona-drop.arrastrando {
  border-color: #2b5e3f;
  background: #eef6f0;
}
.zona-drop:focus-visible {
  outline: 2px solid #2b5e3f;
  outline-offset: 2px;
}
.zona-icono {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: #e8f5e9;
  color: #2b5e3f;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 2px;
}
.zona-titulo {
  font-size: 0.9rem;
  font-weight: 600;
  color: #1d2b22;
}
.zona-ayuda {
  font-size: 0.78rem;
  color: #66736a;
}

.subir-error {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  color: #c62828;
  font-size: 0.82rem;
  font-weight: 600;
}

.rejilla-previas {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(135px, 1fr));
  gap: 12px;
}
.rejilla-previas.unica {
  grid-template-columns: minmax(0, 260px);
}

.tarjeta-previa {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.marco-img {
  position: relative;
  aspect-ratio: 4 / 3;
  border: 1px solid #e5e9e6;
  border-radius: 10px;
  overflow: hidden;
  background: #f2f4f3;
  display: flex;
  align-items: center;
  justify-content: center;
}
.marco-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.img-rota {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: #8a968e;
  font-size: 0.76rem;
  padding: 8px;
  text-align: center;
}
.etiqueta-principal {
  position: absolute;
  left: 6px;
  bottom: 6px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(29, 43, 34, 0.82);
  color: #fff;
  font-size: 0.7rem;
  font-weight: 700;
}
.btn-quitar {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid #e5e9e6;
  background: rgba(255, 255, 255, 0.94);
  color: #1d2b22;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.btn-quitar:hover {
  color: #c62828;
  border-color: #f0c4c4;
}

.acciones-orden {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.btn-orden {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid #e5e9e6;
  background: #fff;
  color: #1d2b22;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.btn-orden:hover:not(:disabled) {
  background: #f2f4f3;
}
.btn-orden:disabled {
  opacity: 0.38;
  cursor: default;
}
.pos-num {
  font-size: 0.74rem;
  color: #66736a;
  font-variant-numeric: tabular-nums;
}

.capa-carga {
  position: absolute;
  inset: 0;
  background: rgba(29, 43, 34, 0.58);
  color: #fff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 600;
}
.spinner {
  width: 20px;
  height: 20px;
  border: 2.5px solid rgba(255, 255, 255, 0.35);
  border-top-color: #fff;
  border-radius: 50%;
  animation: girar 0.75s linear infinite;
}
@keyframes girar {
  to {
    transform: rotate(360deg);
  }
}
</style>
