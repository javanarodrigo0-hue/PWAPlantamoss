<script setup>
/**
 * Tarjeta de un lugar cercano (GET /ia/lugares).
 * Imagen: imagenUrl (Wikipedia) o, si viene null o falla al cargar, la ilustración propia del tipo.
 * Sin v-html: todo el texto se muestra escapado.
 */
import { ref, computed, watch } from 'vue'
import Icono from '@/components/Icono.vue'
import { urlSegura } from '@/utils/plantas'
import { infoTipo, ilustracionTipo } from '@/components/lugares/tipos'

const props = defineProps({
  lugar: { type: Object, required: true }
})

const imagenFallo = ref(false)
watch(
  () => props.lugar?.imagenUrl,
  () => { imagenFallo.value = false }
)

const tipo = computed(() => infoTipo(props.lugar?.tipo))
const ilustracion = computed(() => ilustracionTipo(props.lugar?.tipo))
const fotoUrl = computed(() => (imagenFallo.value ? '' : urlSegura(props.lugar?.imagenUrl)))
const imagen = computed(() => fotoUrl.value || ilustracion.value)
const credito = computed(() => {
  const c = String(props.lugar?.imagenCredito || '').trim()
  return fotoUrl.value && c ? c.slice(0, 60) : ''
})

const distancia = computed(() => {
  const d = Number(props.lugar?.distanciaKm)
  if (props.lugar?.distanciaKm == null || !Number.isFinite(d) || d < 0) return ''
  return `a ${d < 10 ? d.toFixed(1) : Math.round(d)} km`
})

// Enlace a Google Maps: el que manda la API o una búsqueda por nombre y dirección.
const mapsUrl = computed(() => {
  const propia = urlSegura(props.lugar?.url)
  if (propia && /^https?:/i.test(propia)) return propia
  const consulta = [props.lugar?.nombre, props.lugar?.direccion].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`
})

function alFallar() {
  // Solo se cae a la ilustración una vez (si la ilustración fallara no se repite el ciclo).
  if (fotoUrl.value) imagenFallo.value = true
}
</script>

<template>
  <article class="lugar">
    <div class="lugar-media">
      <img
        :src="imagen"
        :alt="fotoUrl ? lugar.nombre : ''"
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
        @error="alFallar"
      />
      <span v-if="credito" class="lugar-credito">Foto: {{ credito }}</span>
    </div>
    <div class="lugar-cuerpo">
      <h3 class="lugar-nombre">{{ lugar.nombre }}</h3>
      <div class="lugar-meta">
        <span class="lugar-chip"><Icono :nombre="tipo.icono" :tamano="12" /> {{ tipo.nombre }}</span>
        <span v-if="distancia" class="lugar-distancia">{{ distancia }}</span>
      </div>
      <p v-if="lugar.descripcion" class="lugar-descripcion">{{ lugar.descripcion }}</p>
      <p v-if="lugar.direccion" class="lugar-direccion">
        <Icono nombre="ubicacion" :tamano="13" />
        <span>{{ lugar.direccion }}</span>
      </p>
      <a :href="mapsUrl" target="_blank" rel="noopener noreferrer" class="lugar-maps">
        Abrir en Maps <Icono nombre="externo" :tamano="14" />
      </a>
    </div>
  </article>
</template>

<style scoped>
.lugar {
  display: flex;
  flex-direction: column;
  height: 100%;
  border: 1px solid #e5e9e6;
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.lugar:hover { transform: translateY(-3px); box-shadow: 0 8px 20px rgba(29, 43, 34, 0.08); }
.lugar-media {
  position: relative;
  aspect-ratio: 16 / 9;
  background: #eef3ef;
  overflow: hidden;
}
.lugar-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
.lugar-credito {
  position: absolute;
  right: 6px;
  bottom: 6px;
  max-width: calc(100% - 12px);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 0.68rem;
  padding: 2px 7px;
  border-radius: 999px;
}
.lugar-cuerpo { padding: 14px 16px 16px; display: flex; flex-direction: column; flex: 1; gap: 8px; }
.lugar-nombre { margin: 0; font-size: 1rem; font-weight: 700; color: #1d2b22; line-height: 1.35; }
.lugar-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.lugar-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #f1f4f2;
  color: #1d2b22;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
}
.lugar-distancia { font-size: 0.8rem; color: #66736a; font-weight: 600; }
.lugar-descripcion {
  margin: 0;
  font-size: 0.88rem;
  color: #66736a;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.lugar-direccion {
  margin: 0;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 0.8rem;
  color: #66736a;
  line-height: 1.4;
}
.lugar-direccion .icono { margin-top: 2px; }
.lugar-maps {
  margin-top: auto;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #2b5e3f;
  color: #fff;
  border-radius: 8px;
  padding: 8px 14px;
  font-size: 0.88rem;
  font-weight: 600;
  text-decoration: none;
}
.lugar-maps:hover { background: #234d34; }
</style>
