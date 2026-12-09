<script setup>
import { ref, onMounted } from 'vue'

const oscuro = ref(localStorage.getItem('tema') === 'oscuro')

function aplicar() {
  document.documentElement.classList.toggle('oscuro', oscuro.value)
}

function alternar() {
  oscuro.value = !oscuro.value
  localStorage.setItem('tema', oscuro.value ? 'oscuro' : 'claro')
  aplicar()
}

onMounted(aplicar)
</script>

<template>
  <button class="btn-tema" @click="alternar">
    {{ oscuro ? '☀️ Modo claro' : '🌙 Modo oscuro' }}
  </button>
</template>

<style scoped>
.btn-tema {
  position: fixed;
  bottom: 20px;
  left: 20px;
  z-index: 9999;
  padding: 10px 16px;
  border: none;
  border-radius: 20px;
  cursor: pointer;
  background: #2e7d32;
  color: white;
  font-weight: bold;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}
</style>
