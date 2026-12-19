# Sistema de Pedidos y Pagos – Panadería Pivalsan (Tacna)

Aplicación web local (React + Node.js/Express + **PostgreSQL**) que digitaliza
el cuaderno de pedidos: por cada pedido registra cuánto se pagó, cuánto falta
y si fue reserva, adelanto o pago completo. Incluye facturación, precios y
reportes.

La base de datos ya **no vive en AWS**: corre en la misma computadora y el
sistema se abre con un icono, como cualquier aplicación.

## 1. Instalación rápida

Requisitos: Node.js 18+ y Docker (para el PostgreSQL local).

```bash
cd panaderia-emanuel
./instalar.sh
```

El instalador:

1. crea `backend/.env` (si no existe),
2. instala las dependencias del backend y del frontend,
3. compila la interfaz web,
4. enciende PostgreSQL en Docker (`docker compose up -d db`),
5. crea las tablas y el usuario `admin`,
6. agrega el icono **Panadería Pivalsan** al escritorio y al menú.

Al terminar, haz doble clic en el icono. El lanzador enciende la base y el
servidor, y abre el sistema en el navegador.

- Usuario: `admin`
- Contraseña: `admin123` (cámbiala editando `ADMIN_PASSWORD` en
  `backend/.env` antes del primer `./instalar.sh`, o crea otro usuario desde
  la API).

También puedes abrirlo a mano con:

```bash
./iniciar.sh
```

## 2. Instalación en Windows (desde USB)

En el USB se incluye la carpeta `PanaderiaPivalsan-Windows`, que ya
trae **Node.js y PostgreSQL portables** (no hace falta instalarlos ni tener
internet):

1. Conecta el USB a la PC con Windows.
2. Abre `PanaderiaPivalsan-Windows` y haz doble clic en `INSTALAR.bat`
   (solo se ejecuta esta vez).
3. El instalador copia el sistema a `C:\Users\<usuario>\PanaderiaPivalsan`,
   crea la base de datos local y pone el icono **Panadería Pivalsan** en el
   Escritorio y en el menú Inicio.
4. De ahí en adelante, haz doble clic en el icono: enciende la base y el
   servidor (sin ventana negra) y abre la web automáticamente.

- Usuario: `admin` · Contraseña: `admin123`
- Datos guardados en `C:\Users\<usuario>\PanaderiaPivalsan\data\pgdata`
- Base inicial: 19 clientes y 14 productos de la hoja diaria (precios en S/ 0.00
  para que los actualices en la pantalla Productos).
- Para apagar el sistema: `detener.bat` dentro de la carpeta instalada.
- Más detalle en `windows/LEEME-WINDOWS.txt`.

> **¿Quieres que funcione desde cualquier lugar y sin depender de esta PC, gratis?**
> Sigue [`DESPLIEGUE_GRATIS.md`](DESPLIEGUE_GRATIS.md): base en **Neon** + servidor
> en **Render** (plan free) + app compilada con la URL fija.

## 2.1 Uso desde el celular (reparto Android e iPhone)

El sistema incluye una pantalla **Reparto** pensada para el celular:
`http://<IP-de-la-PC>:3000/reparto` (o la dirección pública `https://…/reparto`
si publicas el servidor en Internet).

1. Enciende el sistema en la PC con el icono **Panadería Pivalsan**.
2. En la PC entra a la pestaña **Reparto** (o abre `http://localhost:3000/reparto`):
   arriba aparecen las direcciones para el celular. La de **red local**
   (`http://192.168.1.50:3000/reparto`) sirve estando en el mismo Wi-Fi de la
   empresa; la **pública** (cuando configuras `PUBLIC_URL` en `backend/.env`)
   sirve con datos móviles desde cualquier lugar.
3. Conecta el celular a la misma red local o usa la dirección pública.
4. En el celular:

   - **Android (app Flutter instalable):** copia al teléfono
     `Reparto-Pivalsan.apk` (en la raíz del USB, en
     `PanaderiaPivalsan\app\mobile\`, o compílala desde `reparto_pivalsan/`)
     e instálala permitiendo "instalar apps desconocidas". Al abrirla por
     primera vez escribe la dirección de la PC (la misma que muestra Reparto),
     toca **Probar conexión y entrar** y quedará guardada. El icono ⚙ permite
     cambiar la dirección si la PC cambia de IP. La app anterior
     `Pivalsan-Reparto.apk` (WebView) sigue en el USB como respaldo.
   - **iPhone (iOS):** instala el `.ipa` sin firmar generado en la nube
     (Codemagic o GitHub Actions, ver `reparto_pivalsan/README.md`) con
     **Sideloadly** o **AltStore** usando un Apple ID gratuito (dura 7 días y se
     renueva). Con cuenta Apple Developer de pago se puede publicar por
     TestFlight. Como alternativa inmediata sin instalar nada: abre la
     dirección en **Safari** → botón Compartir → **Agregar a pantalla de
     inicio** (PWA *Pivalsan Reparto*).
   - **Cualquier Android sin instalar APK:** abre la dirección en Chrome →
     menú ⋮ → **Agregar a pantalla de inicio** (PWA).

En Reparto el repartidor puede filtrar **Pendientes / Hoy / Todos**, buscar por
cliente, teléfono o pedido, ver los productos, **Llamar** o abrir **WhatsApp**,
pasar a **En preparación**, **Marcar entregado**, **Reactivar** o **Cancelar**
un pedido y registrar un **Cobro** (abono parcial o total). Los pagos quedan
como en la web y se reflejan en Caja y Pagos. Arriba a la derecha está el botón
de actualizar.

**Si el celular no conecta:** en la red local, la PC y el celular deben estar
en la misma red Wi-Fi (sin "aislamiento de clientes" en el router) y el Firewall
de Windows debe permitir Node.js / el puerto 3000 en redes privadas. Para
repartidores **fuera de la empresa** (datos móviles), configura el acceso
remoto (nube o túnel) y compila la app con la dirección fija
`--dart-define=PIVALSAN_SERVER_URL=https://tu-servidor`; así el repartidor abre
la app y ya está dentro, sin escribir nada. Ver `reparto_pivalsan/README.md`
sección 8 y `DESPLIEGUE_GRATIS.md` (opción gratuita con Neon + Render).

**App Reparto Pivalsan (Flutter, Android + iOS):** el proyecto está en
`reparto_pivalsan/` (paquete `com.pivalsan.reparto_pivalsan` en Android y
`com.pivalsan.repartoPivalsan` en iOS). Consume la API directamente
(`/api/pedidos/reparto`, `/api/red`, `/api/pedidos`, `/api/clientes`,
`/api/productos`, `/api/pagos`, `/api/metodos-pago`), tiene su propia interfaz
nativa con filtros, búsqueda, **Nuevo pedido** (para hoy, mañana o cualquier
fecha con calendario), cobro, llamada y WhatsApp, y se abre en Android Studio
como proyecto Flutter. Guía completa (Android, iOS,
Codemagic, GitHub Actions y permisos): `reparto_pivalsan/README.md`.

**APK Android listo:** `reparto_pivalsan/dist/Reparto-Pivalsan.apk` (49 MB,
universal, Android 7.0+, firmado, nombre **Reparto Pivalsan**). Cópialo al
celular e instálalo; para recompilar:

```bash
cd reparto_pivalsan
export PATH="$HOME/development/flutter/bin:$PATH"
export ANDROID_HOME="$HOME/Android/Sdk" JAVA_HOME=/opt/android-studio/jbr
flutter build apk --release
# APK: build/app/outputs/flutter-apk/app-release.apk
```

El proyecto antiguo de Android Studio con WebView queda como respaldo en
`android/` (paquete `com.panaderia.pivalsan.reparto`, APK debug en
`android/app/build/outputs/apk/debug/app-debug.apk`).

## 3. Cómo queda la arquitectura

```
┌────────────────────────────────────────────┐
│  Tu computadora                            │
│                                            │
│  Icono "Panadería Pivalsan"                 │
│        │                                   │
│        ▼                                   │
│  iniciar.sh ──► PostgreSQL local :5432     │
│        │          (contenedor Docker)      │
│        ▼                                   │
│  Node.js :3000  (API + React compilado)    │
│        │                                   │
│        ▼                                   │
│  Navegador: http://localhost:3000          │
└────────────────────────────────────────────┘
```

- **PostgreSQL local**: persistencia de todos los datos. El volumen de Docker
  `panaderia_pgdata` conserva la información aunque se apague la computadora.
- **Backend (Express)**: API REST en `/api/...` y servidor del frontend.
- **Frontend (React + Vite)**: se compila a `frontend/dist` y lo sirve el
  mismo backend, por lo que no hace falta otro servidor.

## 4. Estructura del proyecto

```
panaderia-emanuel/
├── backend/              API REST + conexión a PostgreSQL
│   ├── sql/schema.sql
│   ├── sql/facturacion.sql
│   ├── scripts/          db:init y db:check
│   └── src/...
├── frontend/             Interfaz React + Vite (incluye pantalla Reparto móvil)
│   ├── public/           manifest PWA e iconos para Android/iPhone
│   └── src/...
├── reparto_pivalsan/     App Flutter "Reparto Pivalsan" (Android, iOS y Linux)
│   ├── lib/              Pantallas, API, modelos y widgets
│   ├── android/ ios/     Proyectos nativos (permisos y nombre configurados)
│   ├── codemagic.yaml    CI/CD en la nube para generar el .ipa / APK
│   └── .github/          Workflow de GitHub Actions para iOS
├── android/              App Android Studio anterior (WebView), respaldo
├── desktop/              Icono y creador del acceso directo
├── iniciar.sh            Enciende la base/servidor y abre el sistema
├── instalar.sh           Instalación completa en esta computadora
└── docker-compose.yml    PostgreSQL local
```

## 5. Uso diario

| Acción | Cómo |
|---|---|
| Abrir el sistema | Doble clic en el icono **Panadería Pivalsan** |
| Abrir sin icono | `./iniciar.sh` |
| Reparto desde celular | Pestaña **Reparto**, app **Reparto Pivalsan** o `http://<IP-PC>:3000/reparto` |
| Ver todos los clientes / productos | Barras desplazadoras propias dentro de las tablas de **Clientes** y **Productos** (rueda del ratón, barra lateral o deslizando en táctil) |
| Editar un producto | Pestaña **Productos** → botón **Editar** en la fila → cambia nombre, precio o stock → **Guardar cambios** (los cambios de precio se registran en el historial) |
| Anotar pedidos para mañana u otra fecha | App Reparto Pivalsan → botón **Nuevo pedido** → cliente, productos y **Hoy / Mañana / Elegir fecha** |
| Ver registros del servidor | `logs/servidor.log` |
| Apagar la base de datos | `docker compose stop db` |
| Encender la base | `docker compose up -d db` |
| Verificar la base | `cd backend && npm run db:check` |
| Volver a crear tablas/admin | `cd backend && npm run db:init` |

El servidor queda corriendo en segundo plano; al volver a pulsar el icono
solo se abre el navegador. Si el servidor se detuvo, el lanzador lo inicia
de nuevo.

## 6. Credenciales y configuración

Todo se configura en `backend/.env`:

```env
PORT=3000

DB_HOST=localhost
DB_PORT=5432
DB_USER=panaderia
DB_PASSWORD=panaderia
DB_NAME=panaderia_pivalsan
DB_SSL=false
DB_TIMEZONE=America/Lima

DB_ADMIN_DB=postgres
ADMIN_PASSWORD=admin123
```

Si usas un PostgreSQL instalado directamente (sin Docker), crea el usuario y
la base con esas mismas credenciales o ajusta `DB_USER`/`DB_PASSWORD`
(por ejemplo a `postgres`). Luego ejecuta `cd backend && npm run db:init`.

## 7. Copias de seguridad

Con Docker, un respaldo de la base se hace así:

```bash
docker exec pivalsan-db pg_dump -U panaderia -d panaderia_pivalsan > respaldo.sql
```

Para restaurarlo:

```bash
cat respaldo.sql | docker exec -i pivalsan-db psql -U panaderia -d panaderia_pivalsan
```

## 8. Endpoints principales de la API

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Estado del servidor y de la base |
| POST | `/api/clientes` | Registrar cliente |
| POST | `/api/productos` | Registrar producto |
| PUT | `/api/productos/:id` | Editar producto (nombre, descripción, precio, stock, activo) |
| POST | `/api/usuarios` | Registrar personal |
| POST | `/api/usuarios/login` | Iniciar sesión |
| POST | `/api/pedidos` | Crear pedido con su detalle (calcula el total) |
| GET | `/api/pedidos/reparto?filtro=hoy\|pendientes\|todos` | Pedidos para la pantalla móvil Reparto (incluye cliente, teléfono, ítems y saldo) |
| GET | `/api/pedidos/:id/estado` | Reservado, con adelanto o pagado |
| PATCH | `/api/pedidos/:id/estado` | Cambiar estado: `reservado`, `en_preparacion`, `entregado`, `cancelado` |
| GET | `/api/red` | IPs locales de la PC, direcciones `/reparto` y `reparto_publico` si hay `PUBLIC_URL` |
| POST | `/api/pagos` | Registrar un abono (parcial o total) |
| GET | `/api/caja/resumen?fecha=YYYY-MM-DD` | Cuadre del día |
| POST | `/api/caja/cerrar` | Guardar el cierre de caja |
| GET/POST | `/api/facturas` | Listar / crear factura |
| GET/PUT/DELETE | `/api/facturas/:id` | Ver / editar / eliminar factura |
| PATCH | `/api/facturas/:id/estado` | `pendiente`, `pagada` o `anulada` |
| GET | `/api/facturas/reportes/:tipo` | Reportes de facturas |
| GET | `/api/facturas/reportes/por-cliente/:id` | Reporte por cliente |
| GET | `/api/facturas/reportes/por-anio/:anio` | Cobrado vs. pendiente por año |
| GET/POST/DELETE | `/api/precios` | Historial de precios |

## 9. Desarrollo

```bash
# Terminal 1: backend con recarga automática
cd backend
npm install
npm run dev            # http://localhost:3000

# Terminal 2: frontend con recarga en caliente
cd frontend
npm install
npm run dev            # http://localhost:5173 (proxy /api → :3000)
```

Para la app móvil Flutter (proyecto en `reparto_pivalsan/`):

```bash
cd reparto_pivalsan
export PATH="$HOME/development/flutter/bin:$PATH"
export ANDROID_HOME="$HOME/Android/Sdk" JAVA_HOME=/opt/android-studio/jbr
flutter analyze && flutter test
flutter build apk --release
# APK: build/app/outputs/flutter-apk/app-release.apk
```

El proyecto anterior con WebView sigue en `android/` y se compila con
`./gradlew assembleDebug` (requiere `JAVA_HOME=/opt/android-studio/jbr` y
`ANDROID_HOME=$HOME/Android/Sdk`).

## 10. Módulo de facturación

Se agregó de forma aditiva: las tablas de pedidos no se modifican. Se suman
`datos_facturacion_cliente`, `historial_precios`, `facturas` y
`detalle_factura`. Reglas principales:

- `total = subtotal × (1 − descuento/100) × (1 + impuesto/100)`, calculado en
  el servidor dentro de una transacción.
- El precio de cada línea se sugiere desde el historial vigente a la fecha.
- Reportes de vencidas, del mes, próximas, por cliente y por año.

## 11. Nota sobre la versión anterior en AWS

El proyecto antes apuntaba a RDS MySQL en AWS. Los archivos
`GUIA_DESPLIEGUE_AWS.md` y las referencias históricas se conservan solo como
documentación de la versión anterior. La versión actual funciona 100 % local
con PostgreSQL.
