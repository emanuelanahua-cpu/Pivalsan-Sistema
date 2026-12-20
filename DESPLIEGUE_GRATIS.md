# Despliegue GRATIS: Neon + Render

Todo el sistema queda en Internet **sin pagar nada y sin depender de la PC de la
empresa**: la base de datos en **Neon** (PostgreSQL gratuito) y el servidor
(backend + web + API para la app) en **Render** (plan free).

> **Única limitación del plan gratis:** Render apaga el servicio tras 15 minutos
> sin uso; el primer acceso del día (o tras un rato sin pedidos) tarda
> **30–60 segundos** en despertar y luego responde normal. Neon se suspende a los
> 5 minutos sin uso pero despierta en menos de 1 segundo. Si más adelante quieres
> que nunca se duerma, Render tiene plan pago de ~US$7/mes.

---

## 1. Base de datos en Neon (ya vinculada)

El proyecto de Neon **winter-hill-30567126** (`my-neon-project`, rama
`production`, región São Paulo) ya está vinculado con `neon init`:

- `neon.ts`, `package.json` y `package-lock.json` en la raíz del repo.
- `.env.local` (no se sube a git) con `DATABASE_URL` y `DATABASE_URL_UNPOOLED`.
- El backend lee `.env.local` automáticamente: si hay `DATABASE_URL` usa Neon
  (SSL) y si no, las variables `DB_*` de `backend/.env` (PostgreSQL local).
- Las tablas, el usuario `admin` y los datos base (19 clientes y 14 productos)
  ya se crearon en Neon con `DB_SKIP_CREATE=true npm run db:init`.

Para Render solo necesitas la **cadena de conexión pooled** de Neon
(`postgresql://neondb_owner:...@ep-...-pooler...neon.tech/neondb?sslmode=require`),
que puedes copiar de <https://console.neon.tech/app/projects/winter-hill-30567126>
→ **Connect** → **Pooled connection**. Para verla desde la terminal:
`neon env pull` o `neon connection-string`.

## 2. Subir el sistema a GitHub

En el celular activa el **hotspot** y conecta la PC (GitHub no responde por la
red actual). Luego, en la carpeta del sistema (`panaderia-emanuel`):

```bash
python3 tool/publicar_sistema.py login
# Abre en el celular https://github.com/login/device e ingresa el código que muestra
python3 tool/publicar_sistema.py push
```

Se crea el repositorio público `Pivalsan-Sistema` (backend + frontend +
`render.yaml`). El archivo `backend/.env` **no** se sube (está en `.gitignore`).

## 3. Servidor y web en Render (gratis)

1. Entra a <https://dashboard.render.com> → crea cuenta con **GitHub**.
2. **New → Blueprint** → elige el repositorio `Pivalsan-Sistema`.
   (Enlace directo: `https://dashboard.render.com/blueprint/new?repo=https://github.com/TU-USUARIO/Pivalsan-Sistema`)
3. Render lee `render.yaml` y pide estas variables (las demás ya están puestas):

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | cadena pooled de Neon (`postgresql://...-pooler...neon.tech/neondb?sslmode=require`) |
   | `ADMIN_PASSWORD` | clave para entrar a la web como `admin` (en Neon ya quedó la de `backend/.env`; usa la misma) |

4. **Apply / Deploy**. Espera 2–5 minutos. Render mostrará una URL tipo
   `https://pivalsan.onrender.com` (si el nombre ya está ocupado, agrega un
   sufijo, p. ej. `https://pivalsan-abc1.onrender.com`).
5. Comprueba en el navegador:
   - `https://TU-URL/api/health` → `{"ok":true,"db":"conectada"}`
   - `https://TU-URL/reparto` → pantalla de Reparto; arriba aparece la
     dirección pública para los repartidores.
   - Usuario web: `admin` / la clave que pusiste en `ADMIN_PASSWORD`.

> La primera vez que entres puede tardar ~50 s porque Render está despertando;
> espera y recarga.

### Si prefieres crear el servicio a mano (sin Blueprint)

New → Web Service → conecta `Pivalsan-Sistema`:

- Language/Runtime: **Node**
- Build command:
  `npm --prefix frontend ci && npm --prefix frontend run build && npm --prefix backend ci --omit=dev`
- Start command: `npm --prefix backend run start:cloud`
- Health check path: `/api/health`
- Plan: **Free**, región **Ohio**
- Variables: `NODE_VERSION=22`, `DATABASE_URL` (cadena pooled de Neon),
  `DB_SKIP_CREATE=true`, `DB_TIMEZONE=America/Lima`, `ADMIN_PASSWORD`.

## 4. App de los repartidores ya configurada

La app no pide usuario: si se compila con la dirección fija, al abrir muestra
la elección de área (**Reparto** o **Producción**) y cada área pide su PIN.

PIN por defecto: Reparto `2468` y Producción `1357`. Se pueden cambiar en
Render con las variables `PIN_REPARTO` y `PIN_PRODUCCION`.

### Opción A — GitHub Actions (recomendado, también genera el IPA de iPhone)

1. En GitHub entra a `RepartoPivalsan` → **Settings → Secrets and variables →
   Actions → Variables → New repository variable**:
   - Nombre: `PIVALSAN_SERVER_URL`
   - Valor: `https://TU-URL.onrender.com`
2. Ejecuta el workflow: **Actions → Compilar Reparto Pivalsan (Android + iOS) →
   Run workflow**. O crea una etiqueta (`git tag v1.0.0 && git push origin v1.0.0`)
   para que además publique la Release con el APK y el IPA.
3. Descarga el APK en el celular, instálalo y ábrelo: elige el área y escribe
   su PIN (la primera vez puede tardar ~50 s si Render estaba dormido).

### Opción B — Compilar el APK en esta PC

```bash
cd reparto_pivalsan
export PATH="$HOME/development/flutter/bin:$PATH"
export ANDROID_HOME="$HOME/Android/Sdk" JAVA_HOME=/opt/android-studio/jbr
flutter build apk --release --dart-define=PIVALSAN_SERVER_URL=https://TU-URL.onrender.com
# APK: build/app/outputs/flutter-apk/app-release.apk
```

### Opción C — Probar sin recompilar

Instala el APK actual; en la pantalla de configuración escribe
`https://TU-URL.onrender.com`, toca **Probar conexión y entrar** (puede tardar
hasta 60 s la primera vez) y quedará guardada.

## 5. Lo que ya hace la app y la web

- **Productos**: botón **Editar** por producto (nombre, precio, stock); los
  cambios de precio quedan en el historial.
- **App Reparto**: botón flotante **Nuevo pedido** con cliente (buscador),
  fecha de entrega **Hoy / Mañana / Elegir fecha** (calendario), productos
  − / +, observaciones y total. Sin usar papel: el repartidor anota los pedidos
  de mañana o de otra fecha y al llegar a la empresa ya están registrados.
- **Entrega con pago**: botón **Entregar y cobrar**: elige método de pago
  (Efectivo, Yape, Plin, Tarjeta), cobra todo el saldo pendiente y deja el
  pedido entregado en una sola operación. **Cobrar** sigue disponible para
  adelantos o pagos parciales.
- **App Producción** (misma app, PIN propio): muestra solo productos y stock,
  permite anotar lo producido del día y lo suma al stock con registro diario.
  No muestra pedidos ni repartos.
- **Funciona con datos móviles o Wi-Fi**: ya no exige estar en la misma red.
- **`/api/red`** en Render devuelve automáticamente la URL pública
  (`https://TU-URL/reparto`) sin configurar nada extra; en la PC local sigue
  mostrando la IP de la red.

## 6. Después de crear todo, avísame

Con la URL de Render yo termino de configurar la app
(APK/IPA con la dirección fija), la variable `PIVALSAN_SERVER_URL` y pruebo
crear un pedido real. Si algo falla en Render, en **Logs** del servicio se ve el
error (lo más común: un dedazo en `DB_HOST`, `DB_USER` o `DB_PASSWORD`).
