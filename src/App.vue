<script setup>
import Icono from '@/components/Icono.vue'
import BotonModoOscuro from '@/components/BotonModoOscuro.vue'

import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from '@/layouts/AppHeader.vue'
import AppFooter from '@/layouts/AppFooter.vue'
import ToastContainer from '@/components/ToastContainer.vue'
import InsigniaGanadaModal from '@/components/insignias/InsigniaGanadaModal.vue'
import { useAuthStore } from '@/stores/auth'
import { useInsigniasStore } from '@/stores/insignias'
import LalaBoton from '@/components/lala/LalaBoton.vue'
import { useLalaStore } from '@/stores/lala'
import { useUbicacionStore } from '@/stores/ubicacion'
import { useToast } from '@/composables/useToast'
import { t } from '@/utils/locale'

const auth = useAuthStore()
const insignias = useInsigniasStore()
const lala = useLalaStore()
const ubicacion = useUbicacionStore()
const toast = useToast()
const route = useRoute()

// Monitoreo de conectividad (eventos online/offline del navegador).
const sinConexion = ref(typeof navigator !== 'undefined' ? !navigator.onLine : false)
function alPerderRed() {
  sinConexion.value = true
}
function alRecuperarRed() {
  if (sinConexion.value) {
    sinConexion.value = false
    toast.success(t('conexionRestablecida'))
  }
}
onMounted(() => {
  window.addEventListener('offline', alPerderRed)
  window.addEventListener('online', alRecuperarRed)
})
onBeforeUnmount(() => {
  window.removeEventListener('offline', alPerderRed)
  window.removeEventListener('online', alRecuperarRed)
})

// Con sesión: revisa una vez si hay insignias pendientes. Al cerrar sesión: limpia el estado.
watch(
  () => auth.isAuth,
  (hay) => {
    if (hay) insignias.cargar()
    else {
      insignias.limpiar()
      lala.limpiar() // el chat con LalaWebsite solo vive en memoria mientras hay sesión
      ubicacion.limpiar() // la ubicación compartida (Inicio y chat) tampoco sobrevive al cierre de sesión
    }
  },
  { immediate: true }
)

// Las pantallas del panel de control usan su propio layout (sin header/footer público).
const esPanel = computed(() => route.matched.some((r) => r.meta?.layout === 'panel'))

const mostrarBannerVerificacion = computed(
  () => !esPanel.value && auth.isAuth && auth.user && !auth.emailVerificado && route.name !== 'verificar-correo'
)

// En el panel la clave es fija para no re-montar el layout (sidebar) al cambiar de hija.
const claveVista = computed(() => (esPanel.value ? 'panel' : route.path))
</script>

<template>
  <a href="#contenido" class="saltar-contenido">{{ t('saltarContenido') }}</a>
  <div v-if="sinConexion" class="banner-sin-red" role="alert" aria-live="assertive">
    <div class="contenedor banner-verificar-interior">
      <span><Icono nombre="alerta" :tamano="16" /> {{ t('sinConexion') }}</span>
    </div>
  </div>
  <AppHeader v-if="!esPanel" />
  <div v-if="mostrarBannerVerificacion" class="banner-verificar" role="status">
    <div class="contenedor banner-verificar-interior">
      <span><Icono nombre="correo" :tamano="16" /> Tu correo aún no está verificado.</span>
      <RouterLink to="/verificar-correo">Verifica tu correo</RouterLink>
    </div>
  </div>
  <main id="contenido" class="pm-main" :class="{ 'pm-main-panel': esPanel }">
    <RouterView v-slot="{ Component }">
      <Transition name="pagina" mode="out-in">
        <component :is="Component" :key="claveVista" />
      </Transition>
    </RouterView>
  </main>
  <AppFooter v-if="!esPanel" />
  <ToastContainer />
  <BotonModoOscuro />

  <InsigniaGanadaModal v-if="auth.isAuth" />
  <LalaBoton v-if="auth.isAuth && !esPanel" />
</template>

<style>
.saltar-contenido {
  position: absolute;
  left: -9999px;
  top: 0;
  z-index: 5000;
  background: #fff;
  color: var(--verde);
  padding: 8px 14px;
  border-radius: 0 0 8px 0;
  font-weight: bold;
}
.saltar-contenido:focus { left: 0; }

.banner-sin-red {
  background: #ffebee;
  border-bottom: 1px solid #ef9a9a;
  color: #b71c1c;
  font-size: 0.9rem;
  font-weight: 600;
}
.banner-verificar {
  background: #fff8e1;
  border-bottom: 1px solid #ffe082;
  color: #795548;
  font-size: 0.9rem;
}
.banner-verificar-interior {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px 12px;
  padding: 8px 0;
  text-align: center;
}
.banner-verificar a {
  color: var(--verde);
  font-weight: bold;
}

.pagina-enter-active, .pagina-leave-active { transition: opacity 0.18s ease; }
.pagina-enter-from, .pagina-leave-to { opacity: 0; }
</style>
