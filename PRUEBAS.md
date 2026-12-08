# Esquema de Pruebas de Software, Debug/Release y Políticas de Permisos — Plantamoss 2026

Este documento resume la cobertura de pruebas y cumplimiento técnico de **Plantamoss** en sus tres componentes:
- **Web:** `Plantamoss2026` (Vue 3 + Vite)
- **Backend:** `ApiPlantamoss` (.NET 9 + PostgreSQL 16)
- **App Móvil:** `MobilePlantamoss` (Flutter Android / iOS)

---

## 1. Comandos de ejecución rápida

| Componente | Comando | Qué valida |
|---|---|---|
| **Web (Vue 3)** | `npm test` | Funcionalidad, seguridad (`urlSegura`, cabeceras, CSP, sin `v-html`/`eval`), conectividad (`mensajeError`), localización (`es-MX`/`en-US`), accesibilidad, privacidad y `.env.production` |
| **Web (Build Release)** | `npm run build` | Compilación de producción y code-splitting |
| **Web (Seguridad deps)** | `npm audit` | 0 vulnerabilidades conocidas |
| **Backend (.NET 9)** | `dotnet test` (en `ApiPlantamoss`) | Validaciones, magic bytes y anti path-traversal, JWT + `stamp` + refresh hash, bloqueo anti fuerza bruta, cabeceras de seguridad y `no-store` |
| **App Móvil (Flutter)** | `flutter test` y `flutter analyze` (en `MobilePlantamoss`) | 127 pruebas unitarias y de widgets (auth/refresh, catálogo, mapa, blogs, IA, caché/rendimiento, permisos cámara/galería/GPS, interrupciones de ciclo de vida, localización `es-MX`, Debug vs Release) |
| **Rendimiento / Carga** | `npm run test:rendimiento` | Latencia p50/p95/p99, throughput (req/s) y tasa de error bajo concurrencia contra la API |

---

## 2. Esquema de pruebas en modo Debug vs. Release

| Dimensión | Modo **Debug** | Modo **Release** | Verificación |
|---|---|---|---|
| **URL de API (Móvil)** | Configurable por el desarrollador (mantener presionado logo en Login → IP/puerto local o nube). | Fija a `https://api.plantamoss.online/api` (`kReleaseMode` en `ApiClient.cargarServidor()`). | `cumplimiento_calidad_test.dart` |
| **Transporte de red (Android)** | `src/debug/res/xml/network_security_config.xml` permite HTTP en red local y CAs de usuario para depuración. | `src/main/res/xml/network_security_config.xml` prohíbe cleartext (`cleartextTrafficPermitted="false"`) y acepta solo CAs del sistema. | Inspección de manifiestos + APK release |
| **Manejo de errores y logs** | `FlutterError.presentError` + `debugPrint` (saneado sin tokens ni correos completos). | `ErrorWidget` amigable sin stack traces; `Registro` omite `depuracion`/`info` y sanea tokens/contraseñas. | `api_refresh_test.dart`, `cumplimiento_calidad_test.dart` |
| **Protección de código** | Sin ofuscación para depurar rápido. | R8 (`isMinifyEnabled`, `isShrinkResources`, `proguard-rules.pro` elimina `Log.v/d/i`) + `--obfuscate --split-debug-info` (`scripts/build_release.ps1 -SplitPerAbi`). | `build_release.ps1` |
| **Backend (.NET 9)** | `ASPNETCORE_ENVIRONMENT=Development`: Swagger habilitado, CORS `localhost`, HTTP 5080 permitido. | `Production`: Swagger deshabilitado, `RequireHttps=true`, HSTS 1 año, CORS estricto, `UrlPublica` fuerza `https://`. | `CalidadYSeguridadTests.cs` |
| **Web (Vite)** | `npm run dev` con `.env.development.local`. | `npm run build` con `.env.production` (`https://api.plantamoss.online/api`), minificado, cabeceras CSP/HSTS/Permissions-Policy en `firebase.json`. | `npm test`, `npm run build` |
| **Firma de publicación (Android)** | Llave debug automática. | Requiere `android/key.properties` con keystore propio (excluido de Git) antes de subir a Google Play. | `android/app/build.gradle.kts` |

---

## 3. Políticas de permisos móviles (Android e iOS)

Se aplica el **principio de mínimo privilegio** requerido por Google Play y App Store:

| Permiso | Uso en Plantamoss | Android (`AndroidManifest.xml` + runtime) | iOS (`Info.plist` + runtime) | Política aplicada |
|---|---|---|---|---|
| **Cámara** | Tomar fotos para blogs e identificación de plantas con IA. | `CAMERA`, `<uses-feature required="false"/>`, `<queries> IMAGE_CAPTURE`. Si se deniega, muestra aviso + botón **Abrir ajustes**. | `NSCameraUsageDescription` explicativa + botón **Abrir ajustes** si se deniega. | Solo bajo acción explícita del usuario. |
| **Almacenamiento / Galería** | Seleccionar fotos para blogs o identificación de plantas. | Android 13+: Photo Picker nativo sin permiso amplio. Android ≤12: `READ_EXTERNAL_STORAGE` con `maxSdkVersion="32"`. Botón **Abrir ajustes** si se deniega. | `NSPhotoLibraryUsageDescription` explicativa + botón **Abrir ajustes**. | Acceso limitado al archivo elegido. |
| **GPS (Ubicación)** | Lugares cercanos, noticias locales y eventos en el chat. | `ACCESS_COARSE_LOCATION` y `ACCESS_FINE_LOCATION` (sin segundo plano). Pantalla explicativa previa + `Abrir ajustes` + re-verificación tras volver de Ajustes. | `NSLocationWhenInUseUsageDescription` (solo en uso). | Coordenadas redondeadas a 2 decimales (~1 km), nunca guardadas en BD. |
| **Micrófono** | **No requerido.** | **No declarado** (`RECORD_AUDIO` omitido). | **No declarado** (`NSMicrophoneUsageDescription` omitido). | Bloqueado en Web vía `Permissions-Policy: microphone=()`. |
| **Contactos** | **No requerido.** | **No declarado** (`READ_CONTACTS` / `WRITE_CONTACTS` omitidos). | **No declarado** (`NSContactsUsageDescription` omitido). | Sin acceso a agenda del dispositivo. |
| **SMS** | **No requerido.** | **No declarado** (`SEND_SMS` / `READ_SMS` omitidos). | **No aplicable / no usado.** | Verificación OTP se hace por correo electrónico. |
| **Llamadas** | **No requerido.** | **No declarado** (`CALL_PHONE` / `READ_PHONE_STATE` / `READ_CALL_LOG` omitidos). | **No usado.** | Sin acceso a telefonía ni registro de llamadas. |

Todas estas políticas están declaradas públicamente en el Aviso de Privacidad (`src/views/PrivacidadView.vue`).
