#!/usr/bin/env node
/**
 * Prueba de rendimiento y carga (latencia p50/p95/p99, throughput req/s y tasa de error)
 * contra la API de Plantamoss.
 *
 * Uso:
 *   npm run test:rendimiento
 *   PERF_URL=http://localhost:5080/api PERF_CONCURRENCIA=10 PERF_TOTAL=50 npm run test:rendimiento
 */
const baseUrl = (process.env.PERF_URL || 'https://api.plantamoss.online/api').replace(/\/+$/, '')
const concurrencia = Math.max(1, Number(process.env.PERF_CONCURRENCIA || 5))
const totalPorRuta = Math.max(1, Number(process.env.PERF_TOTAL || 15))
const umbralP95Ms = Number(process.env.PERF_UMBRAL_P95_MS || 2500)
const rutas = ['/health', '/estados', '/plantas?clima=templado']

function percentil(ordenados, p) {
  if (!ordenados.length) return 0
  const idx = Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)
  return ordenados[idx]
}

async function medirRuta(ruta) {
  const tiempos = []
  let ok = 0
  let fallos = 0
  let restantes = totalPorRuta
  const inicioGlobal = performance.now()

  async function worker() {
    while (restantes > 0) {
      restantes--
      const t0 = performance.now()
      try {
        const res = await fetch(`${baseUrl}${ruta}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15000)
        })
        await res.arrayBuffer()
        const ms = performance.now() - t0
        tiempos.push(ms)
        if (res.ok) ok++
        else fallos++
      } catch {
        tiempos.push(performance.now() - t0)
        fallos++
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrencia, totalPorRuta) }, worker))
  const duracionSeg = (performance.now() - inicioGlobal) / 1000
  tiempos.sort((a, b) => a - b)

  return {
    ruta,
    total: totalPorRuta,
    ok,
    fallos,
    reqPorSeg: Number((totalPorRuta / duracionSeg).toFixed(2)),
    p50Ms: Number(percentil(tiempos, 50).toFixed(1)),
    p95Ms: Number(percentil(tiempos, 95).toFixed(1)),
    p99Ms: Number(percentil(tiempos, 99).toFixed(1))
  }
}

console.log(`Prueba de rendimiento contra: ${baseUrl}`)
console.log(`Concurrencia: ${concurrencia} | Peticiones por ruta: ${totalPorRuta} | Umbral p95: ${umbralP95Ms} ms\n`)

const resultados = []
for (const ruta of rutas) {
  resultados.push(await medirRuta(ruta))
}

console.table(resultados)

const errores = resultados.filter((r) => r.fallos > 0 || r.p95Ms > umbralP95Ms)
if (errores.length) {
  console.error('\nIncumplimiento detectado en:', errores.map((e) => e.ruta).join(', '))
  process.exit(1)
}
console.log('\nRendimiento dentro de umbrales (0 errores, p95 <= umbral).')
