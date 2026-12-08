<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import Icono from '@/components/Icono.vue'
import PlantaDetalleModal from '@/components/PlantaDetalleModal.vue'
import api, { mensajeError } from '@/services/api'
import { useLalaStore, MAX_TEXTO } from '@/stores/lala'
import { useInsigniasStore } from '@/stores/insignias'
import { useUbicacionStore } from '@/stores/ubicacion'
import { useToast } from '@/composables/useToast'

const emit = defineEmits(['cerrar'])
const lala = useLalaStore()
const ubicacion = useUbicacionStore()
const insignias = useInsigniasStore()
const toast = useToast()

const SUGERENCIAS = [
  'Eventos de plantas cerca de mí',
  '¿Qué planta aguanta mucho sol?',
  'Plantas de Oaxaca',
  '¿Cómo cuido un nopal?'
]

const ICONOS_EVENTO = {
  reforestacion: 'jacaranda',
  feria: 'flor',
  taller: 'libro',
  jornada: 'brote',
  noticia: 'noticia',
  otro: 'calendario'
}

function iconoEvento(tipo) {
  const clave = String(tipo || '').toLowerCase().trim()
  return ICONOS_EVENTO[clave] || 'calendario'
}

// Formatea la fecha en español (es-MX) o muestra "Fecha por confirmar".
function formatearFechaEvento(fecha) {
  if (!fecha || typeof fecha !== 'string' || !fecha.trim()) return 'Fecha por confirmar'
  const limpio = fecha.trim()
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(limpio)
  let d = null
  if (m) {
    d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  } else {
    const intento = new Date(limpio)
    if (!Number.isNaN(intento.getTime())) d = intento
  }
  if (!d || Number.isNaN(d.getTime())) return 'Fecha por confirmar'
  try {
    return new Intl.DateTimeFormat('es-MX', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(d)
  } catch {
    return limpio
  }
}

// Solo permite enlaces http o https válidos.
function urlSegura(url) {
  if (!url || typeof url !== 'string') return ''
  try {
    const u = new URL(url.trim())
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href
  } catch {
    // URL no válida
  }
  return ''
}

const texto = ref('')
const campo = ref(null)
const lista = ref(null)
const anuncio = ref('') // texto para lectores de pantalla (aria-live)
const pidiendoUbicacion = ref(false)
const avisoUbicacion = ref('')

// Activa la ubicación en el chat. Usa la del store común (si Inicio ya la obtuvo no se vuelve a pedir);
// si no hay, la pide al navegador. Se guarda redondeada a 2 decimales solo en memoria.
async function usarMiUbicacion() {
  if (pidiendoUbicacion.value) return
  avisoUbicacion.value = ''
  if (!ubicacion.coords && !ubicacion.soportada) {
    avisoUbicacion.value = 'Tu navegador no permite compartir la ubicación. Puedes escribir tu ciudad en el chat.'
    return
  }
  pidiendoUbicacion.value = true
  const coords = await ubicacion.obtener()
  pidiendoUbicacion.value = false
  if (coords) {
    lala.fijarUbicacion(coords.lat, coords.lon)
    anuncio.value = 'Ubicación activada para el chat.'
  } else {
    avisoUbicacion.value = 'No se activó tu ubicación. Puedes seguir usando el chat y escribir tu ciudad.'
    anuncio.value = avisoUbicacion.value
  }
}

function quitarUbicacion() {
  lala.quitarUbicacion()
  avisoUbicacion.value = ''
  anuncio.value = 'Ubicación desactivada.'
}

const deshabilitado = computed(() => lala.escribiendo || lala.sinPreguntas)
const puedeEnviar = computed(() => !deshabilitado.value && texto.value.trim().length > 0)

const textoRestantes = computed(() => {
  const n = lala.restantes
  if (n == null) return ''
  return n === 1 ? 'Te queda 1 pregunta hoy' : `Te quedan ${n} preguntas hoy`
})

// Baja la lista hasta el último mensaje.
async function bajar() {
  await nextTick()
  if (lista.value) lista.value.scrollTop = lista.value.scrollHeight
}

// El campo crece con el texto (hasta unas 5 líneas).
function ajustarAlto() {
  const el = campo.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 140) + 'px'
}

async function enviar(valor = texto.value) {
  if (deshabilitado.value || !String(valor).trim()) return
  const peticion = lala.enviar(valor)
  texto.value = ''
  nextTick(ajustarAlto)
  await peticion
}

function onTecla(e) {
  // Enter envía; Shift+Enter hace salto de línea.
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    enviar()
  }
}

function enfocarCampo() {
  nextTick(() => {
    if (!deshabilitado.value && !planta.value) campo.value?.focus()
  })
}

function nuevaConversacion() {
  lala.nuevaConversacion()
  texto.value = ''
  anuncio.value = ''
  nextTick(ajustarAlto)
  enfocarCampo()
}

// Anuncia la respuesta nueva y baja la lista.
watch(
  () => lala.mensajes.length,
  () => {
    const ultimo = lala.mensajes[lala.mensajes.length - 1]
    if (ultimo?.rol === 'asistente') anuncio.value = `LalaWebsite dice: ${ultimo.texto}`
    bajar()
  }
)
watch(() => lala.escribiendo, (v) => {
  bajar()
  if (!v) enfocarCampo()
})
watch(() => lala.error, (v) => { if (v) { anuncio.value = v; bajar() } })
watch(() => lala.mensajeAgotado, (v) => { if (v) anuncio.value = v })

// Detalle de una planta mencionada por LalaWebsite (GET /plantas/{id}).
const planta = ref(null)
const cargandoPlanta = ref(null)
async function abrirPlanta(p) {
  if (cargandoPlanta.value) return
  cargandoPlanta.value = p.idPlanta
  try {
    const { data } = await api.get(`/plantas/${p.idPlanta}`)
    planta.value = data
    // Cuenta la visita igual que el catálogo (insignias y vistas).
    insignias.evento('VER_PLANTA', p.idPlanta)
    api
      .post(`/plantas/${p.idPlanta}/vista`)
      .then(({ data: v }) => {
        if (planta.value?.idPlanta === p.idPlanta && typeof v?.vistas === 'number') {
          planta.value = { ...planta.value, vistas: v.vistas }
        }
      })
      .catch(() => {})
  } catch (err) {
    toast.error(mensajeError(err, 'No se pudo abrir la planta.'))
  } finally {
    cargandoPlanta.value = null
  }
}

// Escape cierra el chat (si no hay un modal abierto encima).
function onEscape(e) {
  if (e.key !== 'Escape') return
  if (planta.value || Number(document.body.dataset.modales || 0) > 0) return
  emit('cerrar')
}

onMounted(() => {
  document.addEventListener('keydown', onEscape)
  bajar()
  enfocarCampo()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onEscape)
})
</script>

<template>
  <section class="lala-chat" role="dialog" aria-modal="false" aria-labelledby="lala-titulo">
    <header class="lala-cabecera">
      <h2 id="lala-titulo" class="lala-titulo">LalaWebsite</h2>
      <div class="lala-acciones">
        <button
          type="button"
          class="lala-accion"
          aria-label="Nueva conversación"
          :disabled="!lala.mensajes.length && !lala.error"
          @click="nuevaConversacion"
        >
          <Icono nombre="chatNuevo" :tamano="16" />
          <span>Nueva conversación</span>
        </button>
        <button type="button" class="lala-cerrar" aria-label="Cerrar chat" @click="emit('cerrar')">
          <Icono nombre="cerrar" :tamano="20" />
        </button>
      </div>
    </header>

    <div ref="lista" class="lala-lista" aria-label="Conversación con LalaWebsite" role="region" tabindex="0">
      <template v-if="!lala.mensajes.length">
        <div class="lala-burbuja lala-asistente">Hola, soy LalaWebsite. Pregúntame sobre plantas y naturaleza de México.</div>
        <div class="lala-sugerencias">
          <button
            v-for="s in SUGERENCIAS"
            :key="s"
            type="button"
            class="lala-sugerencia"
            :disabled="deshabilitado"
            @click="enviar(s)"
          >{{ s }}</button>
        </div>
      </template>

      <div
        v-for="(m, i) in lala.mensajes"
        :key="i"
        class="lala-fila"
        :class="m.rol === 'usuario' ? 'lala-fila-usuario' : 'lala-fila-asistente'"
      >
        <span class="solo-lectores">{{ m.rol === 'usuario' ? 'Tú:' : 'LalaWebsite:' }}</span>
        <div class="lala-burbuja" :class="m.rol === 'usuario' ? 'lala-usuario' : 'lala-asistente'">{{ m.texto }}</div>
        <div v-if="m.plantas?.length" class="lala-plantas">
          <button
            v-for="p in m.plantas"
            :key="p.idPlanta"
            type="button"
            class="lala-planta"
            :aria-busy="cargandoPlanta === p.idPlanta"
            :aria-label="`Ver ${p.nombre}`"
            @click="abrirPlanta(p)"
          >
            <Icono nombre="hoja" :tamano="14" />
            <span>{{ p.nombre }}</span>
          </button>
        </div>
        <div v-if="m.eventos?.length" class="lala-eventos" aria-label="Eventos encontrados">
          <article v-for="(ev, idx) in m.eventos" :key="idx" class="lala-evento">
            <div class="lala-evento-top">
              <span class="lala-evento-icono">
                <Icono :nombre="iconoEvento(ev.tipo)" :tamano="16" />
              </span>
              <div class="lala-evento-info">
                <h3 class="lala-evento-titulo">{{ ev.titulo }}</h3>
                <div class="lala-evento-meta">
                  <span>
                    <Icono nombre="calendario" :tamano="12" />
                    {{ formatearFechaEvento(ev.fecha) }}
                  </span>
                  <span v-if="ev.lugar">
                    <Icono nombre="ubicacion" :tamano="12" />
                    {{ ev.lugar }}
                  </span>
                </div>
              </div>
            </div>
            <p v-if="ev.descripcion" class="lala-evento-desc">{{ ev.descripcion }}</p>
            <span v-if="ev.fuente" class="lala-evento-fuente">{{ ev.fuente }}</span>
            <a
              v-if="urlSegura(ev.url)"
              :href="urlSegura(ev.url)"
              target="_blank"
              rel="noopener noreferrer"
              class="lala-evento-enlace"
            >
              <span>Ver fuente</span>
              <Icono nombre="enlace" :tamano="12" />
            </a>
          </article>
        </div>
      </div>

      <div v-if="lala.escribiendo" class="lala-escribiendo" role="status">
        <span>LalaWebsite está escribiendo</span>
        <span class="lala-puntos" aria-hidden="true"><i></i><i></i><i></i></span>
      </div>

      <div v-if="lala.error" class="lala-error">
        <Icono nombre="alerta" :tamano="16" />
        <span>{{ lala.error }}</span>
        <button v-if="lala.puedeReintentar" type="button" class="lala-reintentar" @click="lala.reintentar()">
          <Icono nombre="reintentar" :tamano="14" />
          Reintentar
        </button>
      </div>
    </div>

    <div class="solo-lectores" aria-live="polite" aria-atomic="true">{{ anuncio }}</div>

    <form class="lala-pie" @submit.prevent="enviar()">
      <div class="lala-ubicacion">
        <template v-if="lala.ubicacion">
          <span class="lala-ubicacion-activa">
            <Icono nombre="ubicacion" :tamano="13" />
            <span>Ubicación activa</span>
          </span>
          <button
            type="button"
            class="lala-ubicacion-quitar"
            aria-label="Quitar ubicación"
            @click="quitarUbicacion"
          >
            <Icono nombre="cerrar" :tamano="12" />
            <span>Quitar</span>
          </button>
        </template>
        <template v-else>
          <button
            type="button"
            class="lala-ubicacion-btn"
            :disabled="pidiendoUbicacion"
            @click="usarMiUbicacion"
          >
            <Icono nombre="ubicacion" :tamano="13" />
            <span>{{ pidiendoUbicacion ? 'Obteniendo...' : 'Usar mi ubicación' }}</span>
          </button>
          <span class="lala-ubicacion-explica">Para buscar eventos cerca de ti (no se guarda).</span>
        </template>
      </div>
      <p v-if="avisoUbicacion" class="lala-ubicacion-aviso" role="status">{{ avisoUbicacion }}</p>
      <p v-if="lala.agotado" class="lala-aviso" role="alert">{{ lala.mensajeAgotado }}</p>
      <p v-else-if="textoRestantes" class="lala-contador">{{ textoRestantes }}</p>
      <div class="lala-entrada">
        <label for="lala-campo" class="solo-lectores">Escribe tu pregunta para LalaWebsite</label>
        <textarea
          id="lala-campo"
          ref="campo"
          v-model="texto"
          class="lala-campo"
          rows="1"
          :maxlength="MAX_TEXTO"
          :disabled="lala.sinPreguntas"
          :placeholder="lala.sinPreguntas ? 'Sin preguntas por hoy' : 'Escribe tu pregunta'"
          @keydown="onTecla"
          @input="ajustarAlto"
        ></textarea>
        <button type="submit" class="lala-enviar" :disabled="!puedeEnviar" aria-label="Enviar">
          <Icono nombre="enviar" :tamano="18" />
        </button>
      </div>
    </form>

    <PlantaDetalleModal :show="!!planta" :planta="planta" @close="planta = null" />
  </section>
</template>

<style scoped>
.lala-chat {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 1500;
  width: 400px;
  max-width: 100vw;
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: #fff;
  border-left: 1px solid #e5e9e6;
  box-shadow: -12px 0 40px rgba(16, 40, 26, 0.18);
  color: #333;
  animation: lala-entrar 0.22s ease;
}
@keyframes lala-entrar {
  from { transform: translateX(24px); opacity: 0; }
  to { transform: none; opacity: 1; }
}

.lala-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid #eef1ef;
}
.lala-titulo {
  margin: 0;
  color: #1d2b22;
  font-size: 1.15rem;
  font-weight: 800;
}
.lala-acciones { display: flex; align-items: center; gap: 6px; }
.lala-accion {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 1px solid #e5e9e6;
  border-radius: 10px;
  background: #fff;
  color: #33413a;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;
}
.lala-accion:hover:not(:disabled) { background: #f2f4f3; border-color: #d5dbd7; }
.lala-accion:disabled { opacity: 0.5; cursor: default; }
.lala-cerrar {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #66736a;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}
.lala-cerrar:hover { background: #f2f4f3; color: #1d2b22; }
.lala-chat button:focus-visible,
.lala-lista:focus-visible { outline: 3px solid #a5d6a7; outline-offset: 2px; }

.lala-lista {
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #f7f8f7;
}
.lala-fila { display: flex; flex-direction: column; gap: 6px; }
.lala-fila-usuario { align-items: flex-end; }
.lala-fila-asistente { align-items: flex-start; }

.lala-burbuja {
  max-width: 85%;
  padding: 10px 14px;
  border-radius: 16px;
  line-height: 1.5;
  font-size: 0.94rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
}
.lala-usuario {
  background: #2b5e3f;
  color: #fff;
  border-bottom-right-radius: 4px;
}
.lala-asistente {
  align-self: flex-start;
  background: #fff;
  color: #33413a;
  border: 1px solid #e5e9e6;
  border-bottom-left-radius: 4px;
}

.lala-sugerencias { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.lala-sugerencia {
  padding: 8px 14px;
  border: 1px solid #c8e6c9;
  border-radius: 999px;
  background: #fff;
  color: #2b5e3f;
  font-size: 0.88rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background 0.2s;
}
.lala-sugerencia:hover:not(:disabled) { background: #e8f5e9; }
.lala-sugerencia:disabled { opacity: 0.5; cursor: default; }

.lala-plantas { display: flex; flex-wrap: wrap; gap: 6px; max-width: 85%; }
.lala-planta {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border: 1px solid #c8e6c9;
  border-radius: 999px;
  background: #e8f5e9;
  color: #1d2b22;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;
}
.lala-planta .icono { color: #2b5e3f; }
.lala-planta:hover { background: #d7eed9; border-color: #a5d6a7; }
.lala-planta[aria-busy='true'] { opacity: 0.6; cursor: progress; }

.lala-eventos {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 90%;
  max-width: 90%;
}
.lala-evento {
  padding: 10px 12px;
  border: 1px solid #dfe5e1;
  border-radius: 12px;
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.lala-evento-top {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.lala-evento-icono {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: #e8f5e9;
  color: #2b5e3f;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.lala-evento-info {
  flex: 1;
  min-width: 0;
}
.lala-evento-titulo {
  margin: 0 0 3px;
  font-size: 0.9rem;
  font-weight: 700;
  color: #1d2b22;
  line-height: 1.3;
}
.lala-evento-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 10px;
  font-size: 0.78rem;
  color: #66736a;
}
.lala-evento-meta span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.lala-evento-desc {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.4;
  color: #37413c;
}
.lala-evento-fuente {
  font-size: 0.76rem;
  font-weight: 600;
  color: #66736a;
}
.lala-evento-enlace {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.82rem;
  font-weight: 600;
  color: #2b5e3f;
  text-decoration: none;
}
.lala-evento-enlace:hover {
  text-decoration: underline;
}

.lala-escribiendo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  align-self: flex-start;
  padding: 8px 14px;
  border-radius: 16px;
  background: #fff;
  border: 1px solid #e5e9e6;
  color: #66736a;
  font-size: 0.88rem;
}
.lala-puntos { display: inline-flex; gap: 3px; }
.lala-puntos i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #3a7a4f;
  animation: lala-punto 1.2s infinite ease-in-out;
}
.lala-puntos i:nth-child(2) { animation-delay: 0.15s; }
.lala-puntos i:nth-child(3) { animation-delay: 0.3s; }
@keyframes lala-punto {
  0%, 80%, 100% { opacity: 0.3; transform: translateY(0); }
  40% { opacity: 1; transform: translateY(-3px); }
}

.lala-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: #ffebee;
  border: 1px solid #ffcdd2;
  color: #b71c1c;
  font-size: 0.88rem;
}
.lala-reintentar {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: auto;
  padding: 5px 10px;
  border: 1px solid #ef9a9a;
  border-radius: 8px;
  background: #fff;
  color: #b71c1c;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
}
.lala-reintentar:hover { background: #fff5f5; }

.lala-pie {
  padding: 10px 14px calc(12px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid #eef1ef;
  background: #fff;
}
.lala-ubicacion {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  margin-bottom: 6px;
}
.lala-ubicacion-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border: 1px solid #c8e6c9;
  border-radius: 999px;
  background: #f4f9f4;
  color: #2b5e3f;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;
}
.lala-ubicacion-btn:hover:not(:disabled) {
  background: #e8f5e9;
  border-color: #a5d6a7;
}
.lala-ubicacion-btn:disabled {
  opacity: 0.6;
  cursor: default;
}
.lala-ubicacion-explica {
  font-size: 0.75rem;
  color: #66736a;
}
.lala-ubicacion-activa {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #e8f5e9;
  color: #1d2b22;
  font-size: 0.78rem;
  font-weight: 600;
}
.lala-ubicacion-activa .icono {
  color: #2b5e3f;
}
.lala-ubicacion-quitar {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  border: 1px solid #dfe5e1;
  border-radius: 999px;
  background: #fff;
  color: #4b5550;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}
.lala-ubicacion-quitar:hover {
  background: #f2f4f3;
  color: #1d2b22;
}
.lala-ubicacion-aviso {
  margin: 0 0 6px;
  font-size: 0.78rem;
  color: #66736a;
}
.lala-contador { margin: 0 0 6px; color: #66736a; font-size: 0.8rem; }
.lala-aviso {
  margin: 0 0 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: #fff8e1;
  border: 1px solid #ffe082;
  color: #795548;
  font-size: 0.85rem;
}
.lala-entrada { display: flex; align-items: flex-end; gap: 8px; }
.lala-campo {
  flex: 1 1 auto;
  min-height: 42px;
  max-height: 140px;
  padding: 10px 12px;
  border: 1px solid #d5dbd7;
  border-radius: 12px;
  font-size: 0.95rem;
  line-height: 1.4;
  resize: none;
  color: #333;
  background: #fff;
}
.lala-campo:focus { outline: none; border-color: #2b5e3f; box-shadow: 0 0 0 3px rgba(165, 214, 167, 0.6); }
.lala-campo:disabled { background: #f2f4f3; color: #8a948e; cursor: not-allowed; }
.lala-enviar {
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 12px;
  background: #2b5e3f;
  color: #fff;
  cursor: pointer;
  transition: background 0.2s;
}
.lala-enviar:hover:not(:disabled) { background: #3a7a4f; }
.lala-enviar:disabled { background: #b8c4bc; cursor: default; }

.solo-lectores {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* Celular: pantalla completa */
@media (max-width: 600px) {
  .lala-chat { width: 100vw; border-left: none; box-shadow: none; }
  .lala-accion span { display: none; }
  .lala-accion { padding: 8px; }
  .lala-burbuja, .lala-plantas { max-width: 92%; }
  .lala-campo { font-size: 1rem; } /* evita el zoom automático de iOS */
}

@media (prefers-reduced-motion: reduce) {
  .lala-chat { animation: none; }
  .lala-puntos i { animation: none; opacity: 0.7; }
}
</style>
