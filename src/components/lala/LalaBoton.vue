<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Icono from '@/components/Icono.vue'
import LalaChat from './LalaChat.vue'
import { useLalaStore } from '@/stores/lala'

const lala = useLalaStore()
const boton = ref(null)

// Si el footer ya se ve en pantalla, el botón sube para no taparlo.
const separacion = ref(0)
let cuadro = 0
function medirFooter() {
  cuadro = 0
  const footer = document.querySelector('.pm-footer')
  if (!footer) { separacion.value = 0; return }
  const visible = window.innerHeight - footer.getBoundingClientRect().top
  separacion.value = Math.max(0, Math.round(visible))
}
function programarMedida() {
  if (!cuadro) cuadro = requestAnimationFrame(medirFooter)
}

// Cuando cambia el alto de la página (otra ruta, contenido cargado) también se mide.
let observador = null

onMounted(() => {
  window.addEventListener('scroll', programarMedida, { passive: true })
  window.addEventListener('resize', programarMedida)
  if (typeof ResizeObserver !== 'undefined') {
    observador = new ResizeObserver(programarMedida)
    observador.observe(document.body)
  }
  medirFooter()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', programarMedida)
  window.removeEventListener('resize', programarMedida)
  observador?.disconnect()
  if (cuadro) cancelAnimationFrame(cuadro)
  lala.cerrar()
})

// Al cerrar el chat el foco regresa al botón.
async function alCerrar() {
  lala.cerrar()
  await nextTick()
  boton.value?.focus()
}
</script>

<template>
  <button
    v-if="!lala.abierto"
    ref="boton"
    type="button"
    class="lala-boton"
    :style="{ '--lala-separacion': separacion + 'px' }"
    aria-haspopup="dialog"
    @click="lala.abrir()"
  >
    <Icono nombre="chat" :tamano="20" />
    <span>LalaWebsite</span>
  </button>
  <LalaChat v-if="lala.abierto" @cerrar="alCerrar" />
</template>

<style scoped>
.lala-boton {
  position: fixed;
  right: 20px;
  bottom: calc(20px + var(--lala-separacion, 0px) + env(safe-area-inset-bottom, 0px));
  z-index: 900;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  border: none;
  border-radius: 999px;
  background: #2b5e3f;
  color: #fff;
  font-size: 0.98rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 22px rgba(16, 40, 26, 0.28);
  transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
}
.lala-boton:hover {
  background: #3a7a4f;
  transform: translateY(-2px);
  box-shadow: 0 12px 26px rgba(16, 40, 26, 0.32);
}
.lala-boton:focus-visible { outline: 3px solid #a5d6a7; outline-offset: 2px; }

@media (max-width: 600px) {
  .lala-boton {
    right: 14px;
    bottom: calc(14px + var(--lala-separacion, 0px) + env(safe-area-inset-bottom, 0px));
    padding: 10px 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lala-boton { transition: none; }
  .lala-boton:hover { transform: none; }
}
</style>
