import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

import {
  normalizar,
  etiquetaClima,
  etiquetaLuz,
  iconoClima,
  urlSegura,
  miniatura,
  formatearFecha
} from '../src/utils/plantas.js'
import {
  LOCALE_POR_DEFECTO,
  LOCALES_SOPORTADOS,
  resolverLocale,
  fijarLocale,
  obtenerLocale,
  t,
  formatearFechaLocalizada,
  formatearNumero
} from '../src/utils/locale.js'
import { mensajeError } from '../src/services/api.js'

const RAIZ = resolve(import.meta.dirname, '..')

function listarArchivos(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) listarArchivos(full, acc)
    else acc.push(full)
  }
  return acc
}

test('1. Funcionalidad: utilidades de plantas, normalización y miniaturas', () => {
  assert.equal(normalizar('  Ciudad de México  '), 'ciudad de mexico')
  assert.equal(normalizar('Nuevo León'), 'nuevo leon')
  assert.equal(etiquetaClima('arido')?.etiqueta, 'Árido')
  assert.equal(etiquetaClima('inexistente'), null)
  assert.equal(etiquetaLuz('sol_directo')?.etiqueta, 'Sol Directo')
  assert.equal(iconoClima('01d'), 'sol')
  assert.equal(iconoClima('desconocido'), 'temperatura')
  assert.equal(
    miniatura('https://upload.wikimedia.org/wikipedia/commons/a/ab/Nopal.jpg', 300),
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Nopal.jpg/330px-Nopal.jpg'
  )
  assert.ok(formatearFecha('2026-11-24T12:00:00Z').includes('2026'))
})

test('2. Seguridad: urlSegura bloquea esquemas peligrosos y permite http/https/relativas', () => {
  assert.equal(urlSegura('javascript:alert(1)'), '')
  assert.equal(urlSegura('data:text/html,<script>alert(1)</script>'), '')
  assert.equal(urlSegura('//sitio-malicioso.com/x.png'), '')
  assert.equal(urlSegura('ftp://archivo.com/a.jpg'), '')
  assert.equal(urlSegura('/img/agave-azul.jpeg'), '/img/agave-azul.jpeg')
  assert.equal(urlSegura('https://plantamoss.online/logo.png'), 'https://plantamoss.online/logo.png')
})

test('3. Seguridad: cabeceras obligatorias en firebase.json y staticwebapp.config.json', () => {
  const fb = JSON.parse(readFileSync(join(RAIZ, 'firebase.json'), 'utf8'))
  const webHosting = fb.hosting.find((h) => h.target === 'web')
  const globales = webHosting.headers.find((h) => h.source === '**').headers
  const mapa = Object.fromEntries(globales.map((h) => [h.key, h.value]))

  assert.equal(mapa['X-Content-Type-Options'], 'nosniff')
  assert.equal(mapa['X-Frame-Options'], 'DENY')
  assert.ok(mapa['Strict-Transport-Security'].includes('max-age='))
  assert.ok(mapa['Content-Security-Policy'].includes("default-src 'self'"))
  assert.ok(mapa['Permissions-Policy'].includes('geolocation=(self)'))
  assert.ok(mapa['Permissions-Policy'].includes('camera=()'))
  assert.ok(mapa['Permissions-Policy'].includes('microphone=()'))

  const swa = JSON.parse(readFileSync(join(RAIZ, 'public/staticwebapp.config.json'), 'utf8'))
  assert.ok(swa.globalHeaders['Permissions-Policy'].includes('geolocation=(self)'))
})

test('4. Seguridad: sin v-html peligroso ni eval en src/', () => {
  const archivos = listarArchivos(join(RAIZ, 'src'))
  for (const archivo of archivos) {
    const contenido = readFileSync(archivo, 'utf8')
    assert.equal(/\beval\s*\(/.test(contenido), false, `eval() encontrado en ${archivo}`)
    if (/v-html\s*=/.test(contenido)) {
      assert.ok(
        archivo.endsWith('PanelIcon.vue'),
        `v-html no permitido fuera de PanelIcon.vue: ${archivo}`
      )
    }
  }
})

test('5. Conectividad: mensajeError traduce fallos de red, timeout y códigos HTTP', () => {
  assert.match(mensajeError({ code: 'ECONNABORTED' }), /tardó demasiado/i)
  assert.match(mensajeError({ code: 'ERR_NETWORK', message: 'Network Error' }), /No se pudo conectar/i)
  assert.equal(
    mensajeError({ response: { status: 422, data: { errors: { email: ['Correo inválido.'] } } } }),
    'Correo inválido.'
  )
  assert.match(mensajeError({ response: { status: 401, data: {} } }), /sesión/i)
  assert.match(mensajeError({ response: { status: 403, data: {} } }), /permiso/i)
  assert.match(mensajeError({ response: { status: 429, data: {} } }), /Demasiados intentos/i)
  assert.match(mensajeError({ response: { status: 500, data: {} } }), /Error interno/i)
})

test('6. Localización: resolución de locales, traducciones y formato de fechas/números', () => {
  assert.equal(LOCALE_POR_DEFECTO, 'es-MX')
  assert.ok(LOCALES_SOPORTADOS.includes('es-MX'))
  assert.ok(LOCALES_SOPORTADOS.includes('en-US'))
  assert.equal(resolverLocale('en'), 'en-US')
  assert.equal(resolverLocale('es-ES'), 'es-MX')
  assert.equal(resolverLocale('fr-FR'), 'es-MX')

  assert.match(t('sinConexion', 'es-MX'), /Sin conexión/i)
  assert.match(t('sinConexion', 'en-US'), /No internet connection/i)

  fijarLocale('en-US')
  assert.equal(obtenerLocale(), 'en-US')
  assert.ok(formatearFechaLocalizada('2026-11-24T12:00:00Z').includes('November'))
  assert.equal(formatearNumero(12345), '12,345')
  fijarLocale('es-MX')
  assert.equal(obtenerLocale(), 'es-MX')
})

test('7. Usabilidad, Accesibilidad y Políticas de Permisos', () => {
  const html = readFileSync(join(RAIZ, 'index.html'), 'utf8')
  assert.ok(html.includes('<html lang="es">'))
  assert.ok(html.includes('name="viewport"'))

  const appVue = readFileSync(join(RAIZ, 'src/App.vue'), 'utf8')
  assert.ok(appVue.includes('saltar-contenido'))
  assert.ok(appVue.includes('banner-sin-red'))
  assert.ok(appVue.includes("addEventListener('offline'"))

  const privacidad = readFileSync(join(RAIZ, 'src/views/PrivacidadView.vue'), 'utf8')
  for (const termino of ['Cámara', 'Almacenamiento', 'GPS', 'Micrófono', 'Contactos', 'SMS', 'Llamadas']) {
    assert.ok(privacidad.includes(termino), `Falta política para ${termino} en PrivacidadView.vue`)
  }
})

test('8. Debug vs Release: .env.production obliga HTTPS hacia producción', () => {
  const envProd = readFileSync(join(RAIZ, '.env.production'), 'utf8')
  assert.match(envProd, /VITE_API_URL=https:\/\/api\.plantamoss\.online\/api/)
})
