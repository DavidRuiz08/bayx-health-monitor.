# BAYX Health Monitor - IoT & Telemetría Médica

**Ingeniería de Sistemas – 2026**  
**Equipo de demo:** Personal clínico ficticio · Soporte tecnológico · Validación de sensores
**Plataforma de Hardware:** ESP32-S3-CAM (V1.5 / GOOUUU) + MAX30102 + MLX90614 + MPU6050 + SSD1306 + Buzzer Piezoeléctrico.

---

## 📡 ¿A DÓNDE ENVIAR LOS POST DESDE TU ESP32?

El backend de la aplicación expone el siguiente endpoint HTTP para recibir los paquetes de telemetría de tu circuito electrónico:

- **Método:** `POST`
- **Ruta Relativa:** `/api/iot/telemetry`
- **URL de Producción:** `https://TU-PROYECTO.vercel.app/api/iot/telemetry`
- **Cabeceras:** `Content-Type: application/json`, `X-Device-Token: TU_TOKEN_IOT`

El dashboard consulta `GET /api/iot/telemetry` cada 5 segundos y actualiza historial, tareas y alertas cada 15 segundos. El acceso a lecturas, historial, tareas y alertas requiere iniciar sesión. La API conserva la telemetría en Supabase Postgres; los campos que el sensor no envíe aparecen como **Sin dato**.

### Despliegue gratuito en Vercel + Supabase

1. Crea un proyecto gratuito de Supabase y ejecuta `supabase/schema.sql` desde **SQL Editor**.
2. Copia la URL de conexión del **Transaction pooler** de Supabase. No la publiques ni la agregues a Git.
3. Importa este repositorio en Vercel con tu cuenta de GitHub.
4. En **Settings → Environment Variables** de Vercel, configura `DATABASE_URL` con la URL del pooler, `APP_PASSWORD` con una contraseña fuerte, `SESSION_SECRET` con un valor aleatorio largo y `DEVICE_TOKEN` con el token de la ESP32. Define los valores solo en Vercel; no los envíes por chat ni los guardes en el repositorio.
5. Despliega desde Vercel. La plataforma asignará una URL `*.vercel.app`; usa esa URL para la app y para la ESP32.
6. La app y las lecturas privadas fallan de forma cerrada si no se configuran los secretos. Agrega el valor de `DEVICE_TOKEN` al firmware como encabezado `X-Device-Token`.

### Monitoreo gratuito con UptimeRobot

En el plan Free, crea un monitor HTTP(s) cada 5 minutos para `https://bayx-health-monitor-psi.vercel.app/api/health`. Responde `200` solo cuando la configuración privada y las tablas de Supabase están listas; en caso contrario responde `503`. No es necesario activar la prueba Pro.

### Estructura del Payload JSON enviado por el ESP32:
```json
{
  "deviceId": "ESP32-S3-CAM-BAYX",
  "heartRate": 72,
  "spO2": 98,
  "temperature": 36.6,
  "movementState": "NORMAL - ACTIVIDAD LEVE",
  "fallDetected": false,
  "gesture": "GESTURE: SMILE (DETECTED)",
  "battery": 94,
  "rssi": -58
}
```

---

## 📁 Estructura del Proyecto (Arquitectura Empresarial)

```
bayx-health-monitor/
├── api/                       # Función serverless para Vercel
│   └── index.ts               # API privada conectada a Supabase Postgres
├── src/
│   ├── components/            # Componentes modulares de interfaz
│   │   ├── Navbar.tsx         # Barra superior (Top Bar Contract 3 zonas)
│   │   ├── DashboardView.tsx  # Panel principal con métricas clínicas
│   │   ├── EcgMonitor.tsx     # Osciloscopio ECG a 60 FPS con Canvas
│   │   ├── VitalCard.tsx      # Tarjetas biométricas (FC, SpO2, Temp, Caídas)
│   │   ├── LiveCameraView.tsx # Stream ESP32-CAM y HUD de gestos
│   │   ├── TaskManager.tsx    # Gestión de tareas clínicas y recordatorios
│   │   ├── HistoryAnalytics.tsx# Gráficas de tendencias y exportación CSV/JSON
│   │   ├── HardwareApiGuide.tsx# Simulador y documentación interactiva POST
│   │   └── AlertsCenter.tsx   # Protocolos SOS, control buzzer y push
│   ├── context/               # Proveedores de estado global
│   │   ├── AuthContext.tsx    # Autenticación y roles (Médico, Cuidador, IoT)
│   │   ├── HealthDataContext.tsx # Sincronización SSE en tiempo real
│   │   └── ThemeContext.tsx   # Modo Oscuro / Claro con persistencia
│   ├── services/              # Lógica de infraestructura y APIs
│   │   ├── apiService.ts      # Cliente HTTP para telemetría y tareas
│   │   ├── soundService.ts    # Sintetizador Web Audio (Buzzer ESP32 pin 4)
│   │   └── notificationService.ts # Web Push Notifications API
│   ├── types/                 # Definiciones TypeScript estrictas
│   │   ├── health.ts          # Signos vitales, umbrales y alertas
│   │   ├── task.ts            # Tareas y cuidados clínicos
│   │   ├── hardware.ts        # Protocolo ESP32 y sensores
│   │   └── auth.ts            # Usuarios y permisos
│   ├── App.tsx                # Ensamblado principal de vistas
│   ├── index.css              # Tailwind CSS v4 (@custom-variant dark)
│   └── main.tsx               # Entry point de React 19
├── server/apiHandler.ts       # Rutas API privadas compartidas
├── supabase/schema.sql        # Esquema persistente de telemetría, tareas y alertas
├── vercel.json                # Configuración de despliegue continuo en Vercel
├── package.json
└── tsconfig.json
```

---

## 🚀 Despliegue en Vercel

El proyecto incluye `vercel.json` para compilar la aplicación React SPA; las rutas `/api/*` se ejecutan como función serverless y guardan sus datos en Supabase.

### Pasos para conectar con Vercel:
1. Sube tu código a GitHub (ver instrucciones de Git abajo).
2. Entra a [vercel.com](https://vercel.com) e inicia sesión con tu cuenta de GitHub.
3. Haz clic en **"Add New Project"** e importa tu repositorio `bayx-health-monitor`.
4. En **Framework Preset**, Vercel detectará automáticamente **Vite**.
5. Las configuraciones de compilación ya están listas:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
6. Agrega en Vercel las variables `DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET` y `DEVICE_TOKEN` antes de desplegar.
7. Haz clic en **"Deploy"**. Vercel configurará el despliegue automático: cada vez que hagas `git push` a la rama `main`, Vercel compilará y desplegará la nueva versión automáticamente.

---

## 🛠️ Comandos de Git para Subir el Proyecto

Abre una terminal en la raíz del proyecto y ejecuta:

```bash
# 1. Inicializar el repositorio Git local
git init

# 2. Agregar todos los archivos
git add .

# 3. Crear el primer commit
git commit -m "feat: BAYX Health Monitor v1.0.0 - FullStack IoT & Real-time Telemetry"

# 4. Cambiar el nombre de la rama principal a main
git branch -M main

# 5. Conectar con tu repositorio remoto de GitHub (reemplaza con tu URL de GitHub)
git remote add origin https://github.com/TU_USUARIO/bayx-health-monitor.git

# 6. Subir el código a GitHub
git push -u origin main
```

---

## 🩺 Características Incluidas

1. **Monitoreo Vital en Tiempo Real**: Frecuencia cardíaca (MAX30102) con osciloscopio animado a 60 FPS, SpO2 %, y Temperatura (MLX90614).
2. **Detección de Caídas y Movimiento**: Integración con acelerómetro MPU6050 y alarma sonora instantánea en caso de impacto.
3. **Cámara ESP32-CAM y Gestos**: Flujo de video en vivo (simulador, webcam local o IP de la ESP32) con HUD de visión computacional (`GESTURE: SMILE (DETECTED)`).
4. **Gestión de Tareas Clínicas**: Calendario y lista interactiva para administración de medicamentos, rondas médicas y chequeos.
5. **Autenticación con Roles**: Médico, Cuidador, Ingeniero IoT y Familiar.
6. **Modo Oscuro Personalizado**: Paleta clínica obsidian de alto contraste y modo claro hospitalario.
7. **Notificaciones Push y Buzzer**: Alarma sonora sintetizada con Web Audio API y notificaciones push nativas del navegador.
