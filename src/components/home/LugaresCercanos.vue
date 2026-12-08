<script setup>
/**
 * Inicio: sección "Lugares cerca de ti" (CONTRATO 9, 9.3 y 9.4).
 * Pide la ubicación una vez por sesión (store común con el chat de LalaWebsite),
 * redondea a 2 decimales y consulta GET /ia/lugares?lat=&lon=&radioKm=25.
 */
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import Icono from '@/components/Icono.vue'
import LugarTarjeta from '@/components/lugares/LugarTarjeta.vue'
import api, { mensajeError } from '@/services/api'
import { useUbicacionStore } from '@/stores/ubicacion'
import { TIPOS_LUGAR, ORDEN_TIPOS, normalizarTipo } from '@/components/lugares/tipos'

const VISIBLES = 6
const RADIO_KM = 25

const ubicacion = useUbicacionStore()

// 'inicial' | 'ubicando' | 'cargando' | 'lista' | 'vacio' | 'sin_permiso' | 'sin_soporte' | 'agotado' | 'error'
const estado = ref('inicial')
const mensaje = ref('')
const lugares = ref([])
const filtro = ref('todos')
const verTodos = ref(false)
const reintentoPermiso = ref(false) // ya pulsó "Activar ubicación" y siguió negada
let peticion = 0
let montado = true

function texto(v, max) {
  const t = v == null ? '' : String(v).trim()
  return max ? t.slice(0, max) : t
}

// Limpia la lista de la API: tolera campos null o ausentes (imagenUrl, imagenCredito, distanciaKm...).
function limpiarLugares(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((l) => l && typeof l === 'object' && texto(l.nombre))
    .map((l) => {
      const d = Number(l.distanciaKm)
      return {
        nombre: texto(l.nombre, 140),
        tipo: normalizarTipo(l.tipo),
        descripcion: texto(l.descripcion, 400),
        direccion: texto(l.direccion, 200),
        distanciaKm: l.distanciaKm != null && Number.isFinite(d) ? d : null,
        url: texto(l.url),
        imagenUrl: texto(l.imagenUrl) || null,
        imagenCredito: texto(l.imagenCredito) || null
      }
    })
}

async function cargarLugares(coords) {
  const id = ++peticion
  estado.value = 'cargando'
  mensaje.value = ''
  try {
    const { data } = await api.get('/ia/lugares', {
      params: {
        lat: Number(Number(coords.lat).toFixed(2)),
        lon: Number(Number(coords.lon).toFixed(2)),
        radioKm: RADIO_KM
      },
      timeout: 60000
    })
    if (!montado || id !== peticion) return
    lugares.value = limpiarLugares(data?.lugares)
    filtro.value = 'todos'
    verTodos.value = false
    estado.value = lugares.value.length ? 'lista' : 'vacio'
  } catch (err) {
    if (!montado || id !== peticion) return
    if (err?.response?.status === 429) {
      estado.value = 'agotado'
      mensaje.value = mensajeError(err, 'Llegaste al límite de búsquedas de hoy. Vuelve mañana.')
    } else {
      estado.value = 'error'
      mensaje.value = mensajeError(err, 'No se pudieron cargar los lugares cercanos.')
    }
  }
}

// Obtiene la ubicación (del store común o pidiéndola al navegador) y carga los lugares.
async function iniciar() {
  if (!ubicacion.coords && !ubicacion.soportada) {
    estado.value = 'sin_soporte'
    return
  }
  if (!ubicacion.coords) estado.value = 'ubicando'
  const coords = await ubicacion.obtener()
  if (!montado) return
  if (coords) {
    reintentoPermiso.value = false
    await cargarLugares(coords)
  } else {
    estado.value = ubicacion.estado === 'no_soportada' ? 'sin_soporte' : 'sin_permiso'
  }
}

function activarUbicacion() {
  reintentoPermiso.value = true
  iniciar()
}

function reintentar() {
  if (ubicacion.coords) cargarLugares(ubicacion.coords)
  else iniciar()
}

onMounted(() => {
  if (ubicacion.coords) {
    cargarLugares(ubicacion.coords)
  } else if (ubicacion.estado === 'sin_pedir' || ubicacion.estado === 'concedida') {
    // Primera vez en la sesión, o ya la había concedido (el navegador no vuelve a preguntar).
    iniciar()
  } else if (ubicacion.estado === 'pidiendo') {
    iniciar() // se une a la petición en curso (p. ej. la del chat)
  } else {
    // Ya se preguntó en esta sesión y la negó o no hay soporte: no se vuelve a preguntar sola.
    estado.value = ubicacion.estado === 'no_soportada' ? 'sin_soporte' : 'sin_permiso'
  }
})

onBeforeUnmount(() => {
  montado = false
})

// Si el chat obtiene la ubicación mientras la sección muestra "Activar ubicación", se aprovecha.
watch(
  () => ubicacion.coords,
  (c) => {
    if (c && (estado.value === 'sin_permiso' || estado.value === 'sin_soporte')) cargarLugares(c)
  }
)

/* ---------- Filtro por tipo y "Ver más" ---------- */
const tiposPresentes = computed(() => {
  const presentes = new Set(lugares.value.map((l) => l.tipo))
  return ORDEN_TIPOS.filter((t) => presentes.has(t))
})
const filtrados = computed(() =>
  filtro.value === 'todos' ? lugares.value : lugares.value.filter((l) => l.tipo === filtro.value)
)
const visibles = computed(() => (verTodos.value ? filtrados.value : filtrados.value.slice(0, VISIBLES)))
const hayMas = computed(() => !verTodos.value && filtrados.value.length > VISIBLES)

function elegirFiltro(t) {
  filtro.value = t
  verTodos.value = false
}
</script>

<template>
  <section class="tarjeta-lugares" aria-labelledby="titulo-lugares">
    <h2 id="titulo-lugares" class="titulo-lugares"><Icono nombre="ubicacion" :tamano="18" /> Lugares cerca de ti</h2>

    <!-- Cargando / obteniendo ubicación -->
    <div v-if="estado === 'inicial' || estado === 'ubicando' || estado === 'cargando'" class="grid-lugares" aria-busy="true">
      <div v-for="n in 3" :key="n" class="lugar-sk">
        <div class="skeleton lugar-sk-img"></div>
        <div class="lugar-sk-cuerpo">
          <div class="skeleton lugar-sk-linea ancha"></div>
          <div class="skeleton lugar-sk-linea corta"></div>
          <div class="skeleton lugar-sk-linea"></div>
        </div>
      </div>
      <span class="sr-solo" role="status">{{ estado === 'cargando' ? 'Buscando lugares cercanos' : 'Obteniendo tu ubicación' }}</span>
    </div>

    <!-- Permiso negado o sin soporte -->
    <div v-else-if="estado === 'sin_permiso' || estado === 'sin_soporte'" class="estado-lugares">
      <p v-if="estado === 'sin_soporte'">Tu navegador no permite compartir la ubicación.</p>
      <p v-else-if="reintentoPermiso">Permite la ubicación en tu navegador e intenta de nuevo.</p>
      <p v-else>Activa tu ubicación para ver lugares cercanos.</p>
      <button v-if="estado === 'sin_permiso'" type="button" class="boton-principal" @click="activarUbicacion">
        <Icono nombre="localizar" :tamano="16" /> Activar ubicación
      </button>
    </div>

    <!-- 429 -->
    <div v-else-if="estado === 'agotado'" class="estado-lugares" role="status">
      <p>{{ mensaje }}</p>
    </div>

    <!-- Error -->
    <div v-else-if="estado === 'error'" class="estado-lugares" role="alert">
      <p>{{ mensaje }}</p>
      <button type="button" class="boton-borde" @click="reintentar">Reintentar</button>
    </div>

    <!-- Vacío -->
    <div v-else-if="estado === 'vacio'" class="estado-lugares">
      <p>No encontramos lugares cerca</p>
    </div>

    <!-- Lista -->
    <template v-else>
      <div v-if="tiposPresentes.length > 1" class="chips-lugares" role="group" aria-label="Filtrar lugares por tipo">
        <button
          type="button"
          class="chip-lugar"
          :class="{ activo: filtro === 'todos' }"
          :aria-pressed="filtro === 'todos'"
          @click="elegirFiltro('todos')"
        >Todos</button>
        <button
          v-for="t in tiposPresentes"
          :key="t"
          type="button"
          class="chip-lugar"
          :class="{ activo: filtro === t }"
          :aria-pressed="filtro === t"
          @click="elegirFiltro(t)"
        >
          <Icono :nombre="TIPOS_LUGAR[t].icono" :tamano="14" /> {{ TIPOS_LUGAR[t].plural }}
        </button>
      </div>

      <div class="grid-lugares">
        <LugarTarjeta v-for="(l, i) in visibles" :key="`${l.nombre}-${i}`" :lugar="l" />
      </div>

      <div v-if="hayMas" class="ver-mas">
        <button type="button" class="boton-borde" @click="verTodos = true">Ver más</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.tarjeta-lugares {
  background: #fff;
  border: 1px solid #e5e9e6;
  border-radius: 14px;
  padding: 20px;
}
.titulo-lugares {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 16px;
  font-size: 1.05rem;
  font-weight: 700;
  color: #1d2b22;
}
.grid-lugares {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: 16px;
  align-items: stretch;
}
.chips-lugares { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.chip-lugar {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #fff;
  color: #1d2b22;
  border: 1px solid #e5e9e6;
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}
.chip-lugar:hover { border-color: #c9d1cc; }
.chip-lugar.activo { background: #2b5e3f; border-color: #2b5e3f; color: #fff; }
.estado-lugares {
  color: #66736a;
  text-align: center;
  padding: 16px 0 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.estado-lugares p { margin: 0; }
.boton-principal {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #2b5e3f;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 8px 14px;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}
.boton-principal:hover { background: #234d34; }
.boton-borde {
  background: #fff;
  color: #1d2b22;
  border: 1px solid #e5e9e6;
  border-radius: 8px;
  padding: 7px 14px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}
.boton-borde:hover { border-color: #c9d1cc; }
.ver-mas { display: flex; justify-content: center; margin-top: 16px; }

.lugar-sk { border: 1px solid #e5e9e6; border-radius: 12px; overflow: hidden; background: #fff; }
.lugar-sk-img { aspect-ratio: 16 / 9; border-radius: 0; }
.lugar-sk-cuerpo { padding: 14px 16px 16px; }
.lugar-sk-linea { height: 14px; margin-bottom: 10px; }
.lugar-sk-linea.ancha { width: 80%; }
.lugar-sk-linea.corta { width: 45%; }
.sr-solo {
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

@media (max-width: 640px) {
  .tarjeta-lugares { padding: 16px; }
}
</style>
