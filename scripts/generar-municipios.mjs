// Genera los contornos de los municipios de Mexico por estado (01..32)
// transformados al sistema de coordenadas SVG de src/assets/data/mexico-estados.json (x: 0..700, y: 0..440).
//
// Fuente oficial: INEGI. Marco Geoestadistico (servicio wscatgeo v2, capa mgem).
// Licencia: Libre Uso MX (Datos Abiertos de Mexico / INEGI).
//
// Uso:
//   node scripts/generar-municipios.mjs [carpeta_cache_inegi] [ruta_svg_validacion]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const rutaEstadosSvg = resolve(raiz, 'src/assets/data/mexico-estados.json')
const dirSalida = resolve(raiz, 'public/data/municipios')

const dirTempDefault =
  'C:/Users/RODRIG~1/AppData/Local/Temp/claude/067e3dc520c1f817/84a18013-df52-474c-b4c7-b7b8fe898474/scratchpad/inegi_raw'
const dirCacheProyecto = resolve(raiz, '.cache/inegi-mgem')

const dirCrudos =
  process.argv[2] || (existsSync(dirTempDefault) ? dirTempDefault : dirCacheProyecto)

const rutaSvgValidacion =
  process.argv[3] ||
  (existsSync(dirname(dirTempDefault))
    ? resolve(dirname(dirTempDefault), 'validacion-municipios.svg')
    : resolve(raiz, '.cache/validacion-municipios.svg'))

// Mapeo oficial de clave INEGI (01..32) al nombre exacto usado en mexico-estados.json
const ESTADOS_POR_CVE = [
  { cve: '01', nombre: 'Aguascalientes' },
  { cve: '02', nombre: 'Baja California' },
  { cve: '03', nombre: 'Baja California Sur' },
  { cve: '04', nombre: 'Campeche' },
  { cve: '05', nombre: 'Coahuila' },
  { cve: '06', nombre: 'Colima' },
  { cve: '07', nombre: 'Chiapas' },
  { cve: '08', nombre: 'Chihuahua' },
  { cve: '09', nombre: 'Ciudad de México' },
  { cve: '10', nombre: 'Durango' },
  { cve: '11', nombre: 'Guanajuato' },
  { cve: '12', nombre: 'Guerrero' },
  { cve: '13', nombre: 'Hidalgo' },
  { cve: '14', nombre: 'Jalisco' },
  { cve: '15', nombre: 'Estado de México' },
  { cve: '16', nombre: 'Michoacán' },
  { cve: '17', nombre: 'Morelos' },
  { cve: '18', nombre: 'Nayarit' },
  { cve: '19', nombre: 'Nuevo León' },
  { cve: '20', nombre: 'Oaxaca' },
  { cve: '21', nombre: 'Puebla' },
  { cve: '22', nombre: 'Querétaro' },
  { cve: '23', nombre: 'Quintana Roo' },
  { cve: '24', nombre: 'San Luis Potosí' },
  { cve: '25', nombre: 'Sinaloa' },
  { cve: '26', nombre: 'Sonora' },
  { cve: '27', nombre: 'Tabasco' },
  { cve: '28', nombre: 'Tamaulipas' },
  { cve: '29', nombre: 'Tlaxcala' },
  { cve: '30', nombre: 'Veracruz' },
  { cve: '31', nombre: 'Yucatán' },
  { cve: '32', nombre: 'Zacatecas' }
]

// Equivalencias de nombres largos del INEGI a mexico-estados.json
export const RENOMBRAR_ESTADO_INEGI = {
  'Coahuila de Zaragoza': 'Coahuila',
  'Michoacán de Ocampo': 'Michoacán',
  'Veracruz de Ignacio de la Llave': 'Veracruz',
  'México': 'Estado de México',
  'Distrito Federal': 'Ciudad de México',
  'Querétaro de Arteaga': 'Querétaro'
}

function distanciaCajas(a, b) {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX)
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY)
  return Math.hypot(dx, dy)
}

function calcularCajaNumeros(nums) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < nums.length; i += 2) {
    const x = nums[i]
    const y = nums[i + 1]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
}

function calcularCajaPathSvg(d, excluirIslasRemotas = false) {
  if (!excluirIslasRemotas) {
    const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number)
    return calcularCajaNumeros(nums)
  }
  const subpaths = d.match(/M[^M]+/g) || [d]
  const cajas = subpaths.map((sp) => {
    const nums = (sp.match(/-?\d+(?:\.\d+)?/g) || []).map(Number)
    const c = calcularCajaNumeros(nums)
    return { ...c, areaCaja: c.w * c.h }
  })
  cajas.sort((a, b) => b.areaCaja - a.areaCaja)
  const principal = cajas[0]
  // Conservar masa continental e islas cercanas (<= 10 unidades SVG de la masa principal)
  const cercanas = cajas.filter((c, idx) => idx === 0 || distanciaCajas(c, principal) <= 10)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const c of cercanas) {
    if (c.minX < minX) minX = c.minX
    if (c.maxX > maxX) maxX = c.maxX
    if (c.minY < minY) minY = c.minY
    if (c.maxY > maxY) maxY = c.maxY
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
}

function extraerAnillosGeoJSON(geometry) {
  if (!geometry) return []
  if (geometry.type === 'Polygon') {
    return [geometry.coordinates]
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates
  }
  if (geometry.type === 'GeometryCollection') {
    const res = []
    for (const g of geometry.geometries || []) {
      res.push(...extraerAnillosGeoJSON(g))
    }
    return res
  }
  return []
}

function distPuntoSegmentoSq(p, a, b) {
  let x = a[0]
  let y = a[1]
  let dx = b[0] - x
  let dy = b[1] - y
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy)
    if (t > 1) {
      x = b[0]
      y = b[1]
    } else if (t > 0) {
      x += dx * t
      y += dy * t
    }
  }
  dx = p[0] - x
  dy = p[1] - y
  return dx * dx + dy * dy
}

function simplificarCadenaRDP(pts, sqTol) {
  const len = pts.length
  if (len <= 2) return pts
  const marcadores = new Uint8Array(len)
  marcadores[0] = 1
  marcadores[len - 1] = 1
  const pila = [[0, len - 1]]

  while (pila.length > 0) {
    const [primero, ultimo] = pila.pop()
    let maxDistSq = 0
    let indice = 0
    const a = pts[primero]
    const b = pts[ultimo]
    for (let i = primero + 1; i < ultimo; i++) {
      const dSq = distPuntoSegmentoSq(pts[i], a, b)
      if (dSq > maxDistSq) {
        indice = i
        maxDistSq = dSq
      }
    }
    if (maxDistSq > sqTol) {
      marcadores[indice] = 1
      if (indice - primero > 1) pila.push([primero, indice])
      if (ultimo - indice > 1) pila.push([indice, ultimo])
    }
  }

  const resultado = []
  for (let i = 0; i < len; i++) {
    if (marcadores[i]) resultado.push(pts[i])
  }
  return resultado
}

function simplificarAnilloCerrado(anillo, tol) {
  if (anillo.length < 3) return []
  // Quitar vertice final repetido si coincide con el inicial
  const pts =
    anillo.length > 1 &&
    anillo[0][0] === anillo[anillo.length - 1][0] &&
    anillo[0][1] === anillo[anillo.length - 1][1]
      ? anillo.slice(0, -1)
      : anillo.slice()

  if (pts.length < 3) return []

  // Buscar dos puntos opuestos para abrir el anillo cerrado en dos cadenas
  let idxOpuesto = 1
  let maxDist = -1
  const p0 = pts[0]
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - p0[0]
    const dy = pts[i][1] - p0[1]
    const d = dx * dx + dy * dy
    if (d > maxDist) {
      maxDist = d
      idxOpuesto = i
    }
  }

  const cadena1 = pts.slice(0, idxOpuesto + 1)
  const cadena2 = [...pts.slice(idxOpuesto), p0]
  const sqTol = tol * tol
  const simp1 = simplificarCadenaRDP(cadena1, sqTol)
  const simp2 = simplificarCadenaRDP(cadena2, sqTol)

  const unidos = [...simp1.slice(0, -1), ...simp2.slice(0, -1)]
  return unidos
}

function fmt1(n) {
  const v = Math.abs(n) < 0.05 ? 0 : n
  return v.toFixed(1)
}

function anilloASvgSubpath(anilloSvg, tol, forzarMinimo = false) {
  const simplificado = simplificarAnilloCerrado(anilloSvg, tol)
  const base = simplificado.length >= 3 ? simplificado : anilloSvg

  // Redondear a 1 decimal y eliminar duplicados consecutivos
  const pares = []
  for (const [x, y] of base) {
    const sx = fmt1(x)
    const sy = fmt1(y)
    const clave = `${sx},${sy}`
    if (pares.length === 0 || pares[pares.length - 1].clave !== clave) {
      pares.push({ x: Number(sx), y: Number(sy), clave })
    }
  }
  while (pares.length > 1 && pares[pares.length - 1].clave === pares[0].clave) {
    pares.pop()
  }

  // Eliminar puntos colineales intermedios tras el redondeo
  if (pares.length > 3) {
    const filtrados = []
    for (let i = 0; i < pares.length; i++) {
      const prev = pares[(i - 1 + pares.length) % pares.length]
      const curr = pares[i]
      const next = pares[(i + 1) % pares.length]
      const cross =
        (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x)
      if (Math.abs(cross) > 1e-6 || filtrados.length < 3) {
        filtrados.push(curr)
      }
    }
    if (filtrados.length >= 3) {
      pares.length = 0
      pares.push(...filtrados)
    }
  }

  if (pares.length < 3) {
    if (!forzarMinimo) return ''
    // Garantizar al menos un triangulo minimo alrededor del centroide del municipio
    let cx = 0
    let cy = 0
    for (const [x, y] of anilloSvg) {
      cx += x
      cy += y
    }
    cx /= anilloSvg.length || 1
    cy /= anilloSvg.length || 1
    return `M${fmt1(cx)},${fmt1(cy)} L${fmt1(cx + 0.2)},${fmt1(cy)} L${fmt1(cx)},${fmt1(cy + 0.2)} Z`
  }

  return 'M' + pares.map((p) => p.clave).join(' L') + ' Z'
}

function areaAnillo(anillo) {
  let area = 0
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    area += (anillo[j][0] + anillo[i][0]) * (anillo[j][1] - anillo[i][1])
  }
  return Math.abs(area) / 2
}

async function obtenerGeoJSONEstado(cve) {
  const archivo = resolve(dirCrudos, `${cve}.json`)
  if (existsSync(archivo)) {
    return JSON.parse(readFileSync(archivo, 'utf8'))
  }
  mkdirSync(dirCrudos, { recursive: true })
  const url = `https://gaia.inegi.org.mx/wscatgeo/v2/geo/mgem/${cve}`
  console.log(`Descargando ${url} ...`)
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`No se pudo descargar ${url}: HTTP ${res.status}`)
  }
  const texto = await res.text()
  writeFileSync(archivo, texto, 'utf8')
  return JSON.parse(texto)
}

function construirMunicipiosEstado(municipiosProyectados, tol) {
  return municipiosProyectados.map((mun) => {
    // Ordenar anillos de mayor a menor area para asegurar que el principal siempre se conserve
    const anillosOrdenados = [...mun.anillos].sort((a, b) => b.area - a.area)
    const subpaths = []
    for (let i = 0; i < anillosOrdenados.length; i++) {
      const anillo = anillosOrdenados[i]
      // Omitir fragmentos insulares/secundarios diminutos en SVG (< 0.04 px^2)
      if (i > 0 && anillo.area < 0.04) continue
      const sp = anilloASvgSubpath(anillo.pts, tol, i === 0)
      if (sp) subpaths.push(sp)
    }
    return {
      cve: mun.cve,
      nombre: mun.nombre,
      d: subpaths.join(' ')
    }
  })
}

async function main() {
  const estadosSvg = JSON.parse(readFileSync(rutaEstadosSvg, 'utf8'))
  const mapaEstadosSvg = new Map(estadosSvg.map((e) => [e.nombre, e]))

  mkdirSync(dirSalida, { recursive: true })

  const indice = []
  const estadisticas = []
  const datosParaValidacion = new Map()
  let totalMunicipios = 0
  let totalBytes = 0

  for (const { cve, nombre } of ESTADOS_POR_CVE) {
    const estadoSvg = mapaEstadosSvg.get(nombre)
    if (!estadoSvg) {
      throw new Error(`Estado "${nombre}" (cve ${cve}) no encontrado en mexico-estados.json`)
    }

    const cajaSvg = calcularCajaPathSvg(estadoSvg.d, true)
    const geojson = await obtenerGeoJSONEstado(cve)

    // Agrupar features por cvegeo por si algun municipio viene fragmentado
    const porMunicipio = new Map()

    for (const feat of geojson.features || []) {
      const props = feat.properties || {}
      const cveMun = String(
        props.cvegeo || `${props.cve_ent || cve}${props.cve_mun || ''}`
      ).trim()
      const nomMun = String(props.nomgeo || props.NOMGEO || props.NOM_MUN || '').trim()
      const polis = extraerAnillosGeoJSON(feat.geometry)

      if (!porMunicipio.has(cveMun)) {
        porMunicipio.set(cveMun, { cve: cveMun, nombre: nomMun, poligonos: [] })
      }
      porMunicipio.get(cveMun).poligonos.push(...polis)
    }

    // Calcular caja de la masa continental del estado (usando el poligono principal de cada municipio)
    // para evitar que islas oceanicas o arrecifes lejanos (ej. Arrecife Alacranes y Cayo Arenas en Yucatan,
    // Islas Revillagigedo en Colima, Isla Guadalupe en BC, Rocas Alijos en BCS, Cayo Arcas en Campeche,
    // Islas Marias en Nayarit) desplacen o encojan el estado respecto al contorno de mexico-estados.json.
    const cajaContinentalGeo = {
      minX: Infinity,
      maxX: -Infinity,
      minY: Infinity,
      maxY: -Infinity
    }

    for (const mun of porMunicipio.values()) {
      mun.poligonosConMeta = mun.poligonos.map((poli) => {
        let minX = Infinity
        let maxX = -Infinity
        let minY = Infinity
        let maxY = -Infinity
        for (const [lon, lat] of poli[0] || []) {
          if (lon < minX) minX = lon
          if (lon > maxX) maxX = lon
          if (lat < minY) minY = lat
          if (lat > maxY) maxY = lat
        }
        return {
          poli,
          area: areaAnillo(poli[0] || []),
          cajaGeo: { minX, maxX, minY, maxY }
        }
      })
      mun.poligonosConMeta.sort((a, b) => b.area - a.area)
      const principal = mun.poligonosConMeta[0]
      if (principal) {
        if (principal.cajaGeo.minX < cajaContinentalGeo.minX)
          cajaContinentalGeo.minX = principal.cajaGeo.minX
        if (principal.cajaGeo.maxX > cajaContinentalGeo.maxX)
          cajaContinentalGeo.maxX = principal.cajaGeo.maxX
        if (principal.cajaGeo.minY < cajaContinentalGeo.minY)
          cajaContinentalGeo.minY = principal.cajaGeo.minY
        if (principal.cajaGeo.maxY > cajaContinentalGeo.maxY)
          cajaContinentalGeo.maxY = principal.cajaGeo.maxY
      }
    }

    let minLat = Infinity
    let maxLat = -Infinity
    for (const mun of porMunicipio.values()) {
      // Conservar siempre el poligono principal del municipio y cualquier isla costera a <= 0.25 grados (~27 km)
      mun.poligonos = mun.poligonosConMeta
        .filter((item, idx) => idx === 0 || distanciaCajas(item.cajaGeo, cajaContinentalGeo) <= 0.25)
        .map((item) => item.poli)

      for (const poli of mun.poligonos) {
        for (const anillo of poli) {
          for (const [lon, lat] of anillo) {
            if (lat < minLat) minLat = lat
            if (lat > maxLat) maxLat = lat
          }
        }
      }
    }

    // Proyeccion equirectangular con factor cos(latitud media)
    const latMedia = (minLat + maxLat) / 2
    const cosLat = Math.cos((latMedia * Math.PI) / 180)

    let minPx = Infinity
    let maxPx = -Infinity
    let minPy = Infinity
    let maxPy = -Infinity

    for (const mun of porMunicipio.values()) {
      for (const poli of mun.poligonos) {
        for (const anillo of poli) {
          for (const [lon, lat] of anillo) {
            const px = lon * cosLat
            const py = -lat
            if (px < minPx) minPx = px
            if (px > maxPx) maxPx = px
            if (py < minPy) minPy = py
            if (py > maxPy) maxPy = py
          }
        }
      }
    }

    const geoW = maxPx - minPx
    const geoH = maxPy - minPy

    // Escala uniforme conservando proporcion + centrado dentro de la caja del estado en mexico-estados.json
    const escala = Math.min(cajaSvg.w / geoW, cajaSvg.h / geoH)
    const anchoEscalado = geoW * escala
    const altoEscalado = geoH * escala
    const offsetX = cajaSvg.minX + (cajaSvg.w - anchoEscalado) / 2
    const offsetY = cajaSvg.minY + (cajaSvg.h - altoEscalado) / 2

    const municipiosProyectados = [...porMunicipio.values()]
      .sort((a, b) => a.cve.localeCompare(b.cve))
      .map((mun) => {
        const anillos = []
        for (const poli of mun.poligonos) {
          // Usar el anillo exterior (y huecos grandes si existieran)
          for (let r = 0; r < poli.length; r++) {
            const anillo = poli[r]
            const pts = anillo.map(([lon, lat]) => [
              offsetX + (lon * cosLat - minPx) * escala,
              offsetY + (-lat - minPy) * escala
            ])
            const area = areaAnillo(pts)
            if (r === 0 || area >= 0.5) {
              anillos.push({ pts, area })
            }
          }
        }
        return { cve: mun.cve, nombre: mun.nombre, anillos }
      })

    // Simplificar geometria asegurando que cada archivo pese menos de ~400 KB (meta < 360 KB)
    let tol = 0.08
    let salidaEstado = construirMunicipiosEstado(municipiosProyectados, tol)
    let jsonTexto = JSON.stringify(salidaEstado)
    while (Buffer.byteLength(jsonTexto, 'utf8') > 360 * 1024 && tol < 1.5) {
      tol = Number((tol + 0.04).toFixed(2))
      salidaEstado = construirMunicipiosEstado(municipiosProyectados, tol)
      jsonTexto = JSON.stringify(salidaEstado)
    }

    const rutaArchivoEstado = resolve(dirSalida, `${cve}.json`)
    writeFileSync(rutaArchivoEstado, jsonTexto + '\n', 'utf8')

    const bytes = Buffer.byteLength(jsonTexto + '\n', 'utf8')
    totalMunicipios += salidaEstado.length
    totalBytes += bytes

    // Calcular caja resultante de los municipios transformados para validacion
    const cajaMun = calcularCajaPathSvg(salidaEstado.map((m) => m.d).join(' '))
    const diffRatio =
      Math.abs(geoW / geoH - cajaSvg.w / cajaSvg.h) / (cajaSvg.w / cajaSvg.h)

    indice.push({ cve, nombre })
    estadisticas.push({
      cve,
      nombre,
      municipios: salidaEstado.length,
      kb: (bytes / 1024).toFixed(1),
      tol,
      cajaSvg,
      cajaMun,
      diffRatioPct: (diffRatio * 100).toFixed(1)
    })

    if (['14', '20', '31'].includes(cve)) {
      datosParaValidacion.set(cve, { nombre, municipios: salidaEstado })
    }
  }

  const rutaIndice = resolve(dirSalida, 'indice.json')
  writeFileSync(rutaIndice, JSON.stringify(indice, null, 2) + '\n', 'utf8')

  // Generar SVG de comprobacion visual fuera de public/
  const coloresDestacados = {
    '14': { fill: 'rgba(30, 136, 229, 0.25)', stroke: '#1565c0' }, // Jalisco (azul)
    '20': { fill: 'rgba(229, 57, 53, 0.25)', stroke: '#b71c1c' }, // Oaxaca (rojo)
    '31': { fill: 'rgba(251, 140, 0, 0.25)', stroke: '#e65100' } // Yucatan (naranja)
  }

  const capasEstados = estadosSvg
    .map(
      (e) =>
        `    <path d="${e.d}" fill="#e8f5e9" stroke="#2b5e3f" stroke-width="0.7" data-estado="${e.nombre}" />`
    )
    .join('\n')

  const capasMunicipios = []
  for (const [cve, info] of datosParaValidacion.entries()) {
    const col = coloresDestacados[cve]
    const paths = info.municipios
      .map(
        (m) =>
          `      <path d="${m.d}" fill="${col.fill}" stroke="${col.stroke}" stroke-width="0.25" data-cve="${m.cve}" data-nombre="${m.nombre}" />`
      )
      .join('\n')
    capasMunicipios.push(`    <g id="municipios-${cve}" data-estado="${info.nombre}">\n${paths}\n    </g>`)
  }

  const contornosEstadosDestacados = estadosSvg
    .filter((e) => ['Jalisco', 'Oaxaca', 'Yucatán'].includes(e.nombre))
    .map(
      (e) =>
        `    <path d="${e.d}" fill="none" stroke="#111111" stroke-width="0.9" stroke-dasharray="2,1" data-contorno="${e.nombre}" />`
    )
    .join('\n')

  const svgContenido = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 440" width="1400" height="880" style="background:#f4f9f4;font-family:Segoe UI,sans-serif">
  <title>Validacion de Municipios de Mexico (Jalisco, Oaxaca y Yucatan sobre los 32 estados)</title>
  <g id="estados-base">
${capasEstados}
  </g>
  <g id="municipios-superpuestos">
${capasMunicipios.join('\n')}
  </g>
  <g id="contornos-referencia">
${contornosEstadosDestacados}
  </g>
  <g id="leyenda" transform="translate(460, 30)">
    <rect x="0" y="0" width="220" height="86" rx="6" fill="#ffffff" stroke="#cccccc" stroke-width="0.8" />
    <text x="12" y="20" font-size="10" font-weight="bold" fill="#1d2b22">Validacion visual (32 estados)</text>
    <rect x="12" y="30" width="10" height="10" fill="rgba(30, 136, 229, 0.4)" stroke="#1565c0" stroke-width="0.8" />
    <text x="28" y="39" font-size="9" fill="#1d2b22">14 Jalisco (125 municipios)</text>
    <rect x="12" y="46" width="10" height="10" fill="rgba(229, 57, 53, 0.4)" stroke="#b71c1c" stroke-width="0.8" />
    <text x="28" y="55" font-size="9" fill="#1d2b22">20 Oaxaca (570 municipios)</text>
    <rect x="12" y="62" width="10" height="10" fill="rgba(251, 140, 0, 0.4)" stroke="#e65100" stroke-width="0.8" />
    <text x="28" y="71" font-size="9" fill="#1d2b22">31 Yucatan (106 municipios)</text>
  </g>
</svg>
`
  mkdirSync(dirname(rutaSvgValidacion), { recursive: true })
  writeFileSync(rutaSvgValidacion, svgContenido, 'utf8')

  console.log('=== RESUMEN DE GENERACION DE MUNICIPIOS ===')
  console.log(`Archivos de estados generados: ${estadisticas.length}`)
  console.log(`Total de municipios: ${totalMunicipios}`)
  console.log(`Tamano total (32 archivos): ${(totalBytes / 1024).toFixed(1)} KB (${(totalBytes / (1024 * 1024)).toFixed(2)} MB)`)
  console.log(`SVG de validacion: ${rutaSvgValidacion}`)
  console.log('\nCVE | Estado               | Muns | Tamano KB | Tol  | Diff Proporcion % | Caja Estado (w x h) -> Caja Mun (w x h)')
  console.log('----+----------------------+------+-----------+------+-------------------+----------------------------------------')
  for (const s of estadisticas) {
    console.log(
      `${s.cve}  | ${s.nombre.padEnd(20)} | ${String(s.municipios).padStart(4)} | ${String(s.kb).padStart(9)} | ${s.tol.toFixed(2)} | ${String(s.diffRatioPct).padStart(16)}% | ${s.cajaSvg.w.toFixed(1)}x${s.cajaSvg.h.toFixed(1)} -> ${s.cajaMun.w.toFixed(1)}x${s.cajaMun.h.toFixed(1)}`
    )
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
