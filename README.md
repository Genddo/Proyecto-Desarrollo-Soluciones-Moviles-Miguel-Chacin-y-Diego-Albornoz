# VoyBus

**VoyBus** es una aplicación móvil y plataforma de gestión orientada a modernizar el transporte público urbano, reducir la incertidumbre de espera de los pasajeros y optimizar la coordinación operativa entre usuarios, conductores y administradores de flota.

A través de la plataforma, los pasajeros pueden consultar líneas, recorridos y paraderos, visualizar en tiempo real la ubicación de los vehículos en circulación, vincularse a un bus mediante código QR o identificador manual, seleccionar su paradero de destino y enviar una solicitud digital de parada. Por su parte, los conductores gestionan sus turnos y viajes compartiendo su geolocalización y recibiendo alertas visuales y sonoras en tiempo real sobre las detenciones solicitadas, mientras que la administración supervisa la red, la flota, la planificación de turnos, el cumplimiento operativo, las incidencias y las alertas del sistema.

---

## Tecnologías Utilizadas

* **Frontend (Aplicación Móvil):** React Native, Expo, React Navigation (Native Stack), Axios, AsyncStorage.
* **Backend (Servidor API REST):** Node.js, Express, CORS, bcryptjs, jsonwebtoken.
* **Base de Datos y ORM:** SQLite (`voybus.sqlite`), Sequelize.
* **Herramientas de Desarrollo:** Visual Studio Code, Android Studio Emulator, Expo Go, Git / GitHub.

---

## Requisitos Previos

* **Node.js** (v18 o superior) y **npm** instalados.
* **Android Studio** con un emulador Android (AVD) configurado o un dispositivo móvil físico con **Expo Go**.
* **Git** para el control de versiones.

---

## Instalación y Configuración

Para poner en marcha el entorno completo de desarrollo en tu equipo local, sigue estos pasos en orden:

### 1. Clonar el repositorio

```bash
git clone https://github.com/Genddo/Proyecto-Desarrollo-Soluciones-Moviles-Miguel-Chacin-y-Diego-Albornoz.git
cd Proyecto-Desarrollo-Soluciones-Moviles-Miguel-Chacin-y-Diego-Albornoz
```

### 2. Configurar e inicializar el Backend

1. Ingresa a la carpeta del servidor:
   ```bash
   cd backend
   ```
2. Instala las dependencias:
   ```bash
   npm install
   ```
   *(Dependencias principales: `express`, `sequelize`, `sqlite3`, `cors`, `bcryptjs`, `jsonwebtoken`, `dotenv`, `nodemon`)*
3. **Inicializar la base de datos y crear el usuario administrador:**
   Ejecuta primero el script de datos iniciales (`seed.js`) y luego el de creación del administrador (`createAdmin.js`):
   ```bash
   node src/database/seed.js
   node src/database/createAdmin.js
   ```
   *Esto creará el archivo persistente `backend/src/database/voybus.sqlite` con los usuarios demo, líneas, recorridos, paraderos, vehículos, turnos y viajes de prueba.*

   > **Advertencia sobre `seed.js`:** Este script ejecuta `sequelize.sync({ force: true })`, por lo que reinicia todas las tablas y borra datos previos. Úsalo únicamente para inicializar o restablecer una base de datos limpia de demostración. El script auxiliar `corregirViajesDemo.js` no requiere ejecutarse en una instalación nueva.

4. Inicia el servidor en modo desarrollo:
   ```bash
   npm run dev
   ```
   *El servidor quedará activo en `http://localhost:8080` con el simulador GPS de viajes funcionando.*

### 3. Configurar y ejecutar el Frontend

1. Abre una **segunda terminal** en la raíz del proyecto e ingresa a `frontend`:
   ```bash
   cd frontend
   ```
2. Instala las dependencias:
   ```bash
   npm install
   ```
3. **Configurar la URL de la API (según entorno):**
   * **Emulador de Android (Android Studio):** por defecto apunta a `http://10.0.2.2:8080/api` (o `http://localhost:8080/api` según configuración).
   * **Dispositivo físico (Expo Go):** crea un archivo `.env` local dentro de `frontend/` (no subirlo a Git) con la IPv4 local de tu computador:
     ```env
     EXPO_PUBLIC_API_URL=http://IP_DEL_COMPUTADOR:8080/api
     ```
     *(En Windows puedes obtener tu IPv4 ejecutando `ipconfig` en la terminal).*
4. Inicia Expo:
   ```bash
   npx expo start -c
   ```
5. **Abrir la aplicación:**
   * **En Emulador Android:** con el emulador encendido, presiona la tecla **`a`** en la terminal de Expo.
   * **En teléfono físico:** escanea el código QR con **Expo Go** (si usas red externa o bloqueo de red local, puedes iniciar con `npx expo start --tunnel --clear`, asegurando que el puerto `8080` del backend sea accesible desde el teléfono).

---

## Variables de Entorno

### Backend (`backend/.env` - Opcional)

El servidor cuenta con valores por defecto para desarrollo local, pero puedes personalizarlos creando `backend/.env`:

```env
PORT=8080
NODE_ENV=development
DB_STORAGE=./src/database/voybus.sqlite
JWT_SECRET=tu_clave_secreta_local
```

* **`PORT`**: Puerto HTTP del servidor Express (por defecto `8080`).
* **`NODE_ENV`**: Entorno de ejecución (`development`).
* **`DB_STORAGE`**: Ruta de almacenamiento de la base de datos SQLite.
* **`VOYBUS_DISABLE_GPS_SIMULATOR`**: Si se define en `"1"`, desactiva temporalmente el simulador automático de movimiento GPS para probar alertas de ubicación desactualizada.

### Frontend (`frontend/.env` - Opcional)

```env
EXPO_PUBLIC_API_URL=http://10.0.2.2:8080/api
```

---

## Ejecución Rápida (Entorno ya instalado)

Cuando las dependencias y la base de datos ya fueron inicializadas anteriormente:

1. **Terminal 1 (Backend):**
   ```bash
   cd backend
   npm run dev
   ```
   *Verificación rápida:* abrir `http://localhost:8080/api/health` en el navegador.

2. **Terminal 2 (Frontend):**
   ```bash
   cd frontend
   npx expo start
   ```
   *Presionar **`a`** para lanzar en Android Studio Emulator.*

---

## Cuentas de Demostración

Tras ejecutar `seed.js` y `createAdmin.js`, quedan disponibles las siguientes cuentas para pruebas funcionales:

| Rol | Correo | Contraseña | Acceso y alcance |
| :--- | :--- | :--- | :--- |
| **Pasajero** | `user@voybus.cl` | `Clave123!` | Consulta de red, mapa en vivo, vinculación a bus, solicitud de parada, favoritos, historial y notificaciones. |
| **Conductor** | `conductor@voybus.cl` | `Chofer123!` | Gestión de turnos, inicio/cierre de viaje, envío de ubicación GPS, recepción de solicitudes de parada e incidencias. |
| **Administrador** | `admin@voybus.cl` | `Admin123!` | Gestión de red (`ADM-01`), flota (`ADM-02`), turnos (`ADM-03`), monitoreo operativo (`ADM-04`) y alertas (`NTF-03`). |

*(También es posible registrar nuevas cuentas de pasajero desde la pantalla de registro o navegar en modo invitado para consultas públicas de red).*

---

## Alcance Funcional y Documentación de la API

Todos los endpoints del servidor se exponen bajo el prefijo `/api` en formato **JSON**.

### 1. Estado del Servidor
* `GET /api/health` — Verifica que el servidor Express esté activo.

### 2. Acceso y Cuentas (`ACC-01` a `ACC-07`)
* `POST /api/auth/register` — Registro de pasajeros con validación de contraseña segura (8–15 caracteres, mayúscula, minúscula, número y símbolo) y prevención de duplicados.
* `POST /api/auth/login` — Inicio de sesión con manejo de errores genéricos y bloqueo temporal tras intentos fallidos repetidos.
* `POST /api/auth/logout` — Cierre de sesión seguro y limpieza de sesión local.
* Gestión de perfil, cambio/recuperación de contraseña, vinculación de métodos de acceso y consulta pública en modo invitado desde las pantallas de acceso y perfil.

### 3. Red de Transporte (`RED-01` a `RED-03`)
* `GET /api/red/lines` — Catálogo de líneas, sentidos, horarios y estado operativo (accesible sin sesión).
* `GET /api/red/stops` — Búsqueda de paraderos por nombre o código y asociación con recorridos.
* `GET /api/red/vehicles` — Consulta en tiempo real de vehículos con viaje activo, última posición GPS y hora de actualización.

### 4. Viaje y Solicitud de Parada (`VIA-01` a `VIA-03`)
* `POST /api/passenger/link` — Vinculación manual o por código QR a un vehículo con viaje en curso, evitando vinculaciones simultáneas duplicadas.
* Endpoints bajo `/api/passenger` — Selección de paradero destino (únicamente paraderos aún no superados en el recorrido), solicitud digital de parada sin duplicados y seguimiento del avance del viaje.

### 5. Conductor, Turnos y Vehículos (`VEH-01` a `VEH-03`)
* `POST /api/shifts/start` y `POST /api/shifts/end` — Inicio y cierre de turnos asignados con control de fecha programada y tolerancias.
* `POST /api/trips/start` y `POST /api/trips/end` — Inicio y finalización de viajes activos.
* `POST /api/trips/location` — Actualización periódica de coordenadas GPS del vehículo.
* `GET /api/trips/:id_viaje/alerts` — Recepción en tiempo real de solicitudes de parada pendientes ordenadas por secuencia de recorrido.

### 6. Administración de Red y Operación (`ADM-01` a `ADM-04`)
*(Requieren autenticación con token y rol `admin`)*
* `GET /api/admin/network/...` — Gestión de líneas, recorridos, paraderos y asociaciones (`ADM-01`).
* `GET / POST / PUT /api/admin/fleet/drivers` y `/vehicles` — Alta, consulta y actualización de conductores y vehículos (`ADM-02`).
* `GET / POST / PUT /api/admin/fleet/shifts` — Planificación y control de turnos y viajes (`ADM-03`).
* `GET /api/admin/monitoring` — Monitoreo en tiempo real de viajes en curso, última posición GPS, incidencias y solicitudes de parada (`ADM-04`).

### 7. Notificaciones y Avisos (`NTF-01` a `NTF-03`)
* Avisos contextuales para pasajeros (`NTF-01`) y conductores (`NTF-02`).
* `GET /api/notifications/admin` — Alertas administrativas por turnos atrasados, incidencias, vehículos fuera de servicio y GPS desactualizado, con marcado de lectura y control de duplicados (`NTF-03`).

---

## Estructura del Proyecto

```text
Proyecto-Desarrollo-Soluciones-Moviles-Miguel-Chacin-y-Diego-Albornoz/
├── backend/
│   ├── src/
│   │   ├── config/          # Configuración de conexión a SQLite (database.js)
│   │   ├── controllers/     # Controladores HTTP (auth, red, trip, passengerTrip, shift, admin, notification)
│   │   ├── database/        # Scripts seed.js, createAdmin.js y archivo voybus.sqlite
│   │   ├── middlewares/     # Middlewares de autenticación y validación
│   │   ├── models/          # Modelos relacionales de Sequelize
│   │   ├── routes/          # Definición de rutas REST (.routes.js)
│   │   ├── services/        # Lógica de negocio (.service.js)
│   │   ├── utils/           # Utilidades y simulador GPS
│   │   ├── app.js           # Configuración principal de Express
│   │   └── server.js        # Punto de entrada del servidor
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/      # Componentes reutilizables (mapa Leaflet, tarjetas, etc.)
│   │   ├── screens/         # Pantallas por rol (Pasajero, Conductor, AdminNetwork, AdminFleet, AdminShifts, AdminMonitoring, Perfil, Notificaciones)
│   │   ├── services/        # Cliente HTTP Axios (api.js) y servicios de sesión
│   │   └── theme/           # Paleta de colores oficial (colors.js)
│   ├── App.js               # Navegación principal (Stack Navigator)
│   ├── app.json
│   └── package.json
└── README.md
```

---

## Guía de Pruebas y Simulación

### Flujos de verificación recomendados
1. **Persistencia:** ejecutar `seed.js` y `createAdmin.js`, crear o modificar registros desde la app, reiniciar el servidor backend y confirmar que los datos persisten en `voybus.sqlite`.
2. **Acceso y validación (`ACC`):** probar inicio de sesión válido, rechazo de credenciales incorrectas, registro con validación de contraseña y cierre de sesión con bloqueo de navegación hacia atrás.
3. **Red y pasajero (`RED`, `VIA`):** consultar líneas/paraderos sin sesión, visualizar los 3 buses activos iniciales en el mapa, vincularse a un bus activo y enviar una solicitud de parada válida.
4. **Conductor (`VEH`):** ingresar como `conductor@voybus.cl`, revisar turno y viaje activo, actualizar ubicación y verificar alertas de parada.
5. **Administración y notificaciones (`ADM`, `NTF`):** ingresar como `admin@voybus.cl`, revisar gestión de red, flota, turnos, monitoreo en vivo y avisos administrativos.

### Simulación de GPS atrasado (Pruebas de `ADM-04` y `NTF-03`)
Para verificar las alertas por ubicación GPS desactualizada, detén el backend y ejecútalo deshabilitando temporalmente el simulador automático (en PowerShell dentro de `backend/`):

```powershell
$env:VOYBUS_DISABLE_GPS_SIMULATOR="1"
npm run dev
```

Para reactivar el simulador GPS normal:

```powershell
Remove-Item Env:VOYBUS_DISABLE_GPS_SIMULATOR -ErrorAction SilentlyContinue
npm run dev
```

---

## Estado de Desarrollo y Limitaciones Conocidas

* **Alcance académico:** El sistema corresponde a un prototipo funcional desarrollado para la asignatura *Desarrollo de Soluciones Móviles* (Universidad Católica del Norte, Entrega 3) y no está configurado para despliegue público en producción.
* **Autenticación con Google:** El flujo OAuth externo con Google depende de credenciales y URI de redirección específicas de entorno en Google Cloud / Expo, por lo que las pruebas de acceso principales se validan mediante autenticación local con correo/contraseña y modo invitado.
* **Ubicación GPS:** En entorno de emulador se emplea geolocalización simulada desde el backend para demostrar el desplazamiento continuo de los vehículos en el mapa.
* **Control de versiones:** El código integrado y verificado para la entrega se encuentra consolidado en la rama `main` (integrada desde `dev`, `DiegoAlbornoz` y `MiguelChacin`).

---

## Autores

* **Miguel Chacin**
* **Diego Albornoz**
