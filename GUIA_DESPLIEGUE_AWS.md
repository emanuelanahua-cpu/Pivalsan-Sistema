> **Nota:** esta guía corresponde a la versión anterior con AWS (RDS MySQL +
> EC2). La versión actual funciona de forma local con PostgreSQL y se instala
> con `./instalar.sh`. Consulta `README.md` para el uso vigente.

# Guía Completa de Despliegue en AWS y Configuración de MySQL
### Sistema de Pedidos, Facturación y Caja — Panadería Emanuel

---

## 1. Estado de la Base de Datos (MySQL)

Tu proyecto **ya está completamente desarrollado y estructurado para MySQL**:
- **Conector y Pool:** Utiliza `mysql2/promise` para consultas asíncronas de alto rendimiento y gestión eficiente de conexiones (`backend/src/config/db.js`).
- **Esquema Relacional Completo (12 tablas):**
  - **Módulo Base (`backend/sql/schema.sql`):** `usuarios`, `clientes`, `productos`, `metodos_pago`, `pedidos`, `detalle_pedido`, `pagos`, `cierre_caja` y la vista calculada `vista_estado_pedidos`.
  - **Módulo de Facturación (`backend/sql/facturacion.sql`):** `datos_facturacion_cliente`, `historial_precios`, `facturas`, `detalle_factura`.
- **Scripts de Automatización Incluidos:**
  - `npm run db:init`: Crea la base de datos, ejecuta ambos archivos SQL e inserta el usuario administrador inicial.
  - `npm run db:check`: Comprueba la conexión y verifica que existan las 12 tablas.

---

## 2. Cómo Probar MySQL Localmente (en tu PC)

Si deseas probar la aplicación en tu computadora antes de subir a AWS:

### Opción A: Usando XAMPP
1. Abre el **Panel de Control de XAMPP** y dale clic en **Start** al módulo **MySQL**.
2. En `backend/.env` coloca:
   ```ini
   PORT=3000
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=panaderia_emanuel
   ```
3. Abre una terminal en `backend` y ejecuta:
   ```bash
   npm run db:init
   npm run db:check
   ```
4. Inicia la aplicación:
   ```bash
   npm run dev
   ```

---

## 3. Arquitectura en AWS

```mermaid
flowchart LR
    subgraph Internet
        User[Navegador Web / Clientes]
    end

    subgraph AWS VPC
        subgraph EC2 Instance [Instancia EC2 - Ubuntu 22.04]
            NodeApp[Node.js + Express :3000\nSirve API y Frontend React]
            PM2[PM2 Process Manager]
        end

        subgraph RDS Instance [Amazon RDS MySQL 8.0]
            MySQLDB[(Base de Datos\npanaderia_emanuel)]
        end
    end

    User -->|HTTP :3000 o :80| NodeApp
    NodeApp -->|MySQL :3306\nSeguro y Privado| MySQLDB
```

---

## 4. Paso a Paso: Subir a Amazon Web Services (AWS)

### PASO 1: Crear la Base de Datos MySQL en AWS RDS
1. Inicia sesión en la **Consola de AWS** y busca el servicio **RDS**.
2. Haz clic en **Create database** (Crear base de datos).
3. Selecciona:
   - **Método de creación:** *Standard create*.
   - **Motor (Engine type):** **MySQL** (versión 8.0.x).
   - **Plantillas (Templates):** **Free tier** (Capa gratuita).
4. **Configuración de la instancia:**
   - **DB instance identifier:** `panaderia-emanuel-db`
   - **Master username:** `admin`
   - **Master password:** Asigna una contraseña segura y **anótala** (ej. `PanaderiaSegura2026!`).
5. **Configuración de almacenamiento:**
   - Tipo de instancia: `db.t3.micro` (o `db.t4g.micro`).
   - Almacenamiento: 20 GB (General Purpose SSD gp2 o gp3).
6. **Conectividad:**
   - **VPC:** Deja la predeterminada (Default VPC).
   - **Public access:**
     - Si vas a ejecutar `db:init` desde tu PC: selecciona **Yes** (temporalmente).
     - Si vas a ejecutar `db:init` desde la propia EC2: puedes dejar **No** (más seguro).
   - **VPC security group:** Selecciona *Create new* y nómbralo `sg-rds-panaderia`.
7. Haz clic en **Create database** al final.
   > ⏳ Espera unos 5 a 10 minutos hasta que el estado cambie a **Available** (Disponible).
8. Haz clic en el nombre de la base de datos y copia el **Endpoint** (ejemplo: `panaderia-emanuel-db.cxxxxxx.us-east-1.rds.amazonaws.com`).

---

### PASO 2: Configurar los Grupos de Seguridad (Security Groups)

Para que el servidor web (EC2) pueda conectarse a la base de datos (RDS):
1. En la consola de AWS ve a **EC2** → **Security Groups**.
2. Busca el grupo de tu RDS (`sg-rds-panaderia`), ve a la pestaña **Inbound rules** (Reglas de entrada) y haz clic en **Edit inbound rules**.
3. Añade una regla:
   - **Tipo:** `MySQL/Aurora` (Puerto `3306`).
   - **Origen (Source):**
     - Si conectas desde la EC2: selecciona el Security Group de tu EC2 (`sg-ec2-panaderia`).
     - Si conectas desde tu casa para probar: selecciona `My IP`.
4. Guarda las reglas (**Save rules**).

---

### PASO 3: Crear el Servidor en AWS EC2
1. En la consola de AWS ve a **EC2** → **Launch instance** (Lanzar instancia).
2. **Nombre:** `panaderia-servidor`.
3. **Sistema operativo (AMI):** **Ubuntu Server 22.04 LTS** (Free tier eligible).
4. **Tipo de instancia:** `t2.micro` (Free tier eligible).
5. **Key pair (Par de claves):**
   - Haz clic en *Create new key pair*.
   - Nombre: `panaderia-key`.
   - Tipo: `RSA`, formato `.pem`.
   - Haz clic en **Create key pair** y se descargará a tu computadora (`panaderia-key.pem`).
6. **Configuración de red (Network settings / Security Group):**
   - Crear un nuevo Security Group `sg-ec2-panaderia`.
   - Permitir **SSH** (puerto 22) desde *Anywhere* (`0.0.0.0/0`) o *My IP*.
   - Permitir **HTTP** (puerto 80) desde *Anywhere* (`0.0.0.0/0`).
   - Añadir regla de puerto personalizado: **TCP**, puerto **3000**, origen *Anywhere* (`0.0.0.0/0`).
7. Haz clic en **Launch instance**.
8. Una vez iniciada, haz clic en la instancia y copia su **Public IPv4 address** (IP pública).

---

### PASO 4: Conectar por SSH desde Windows a tu EC2

1. Abre **PowerShell** en tu computadora y navega hasta donde guardaste tu llave `panaderia-key.pem` (por ejemplo en Descargas):
   ```powershell
   cd ~/Downloads
   ```
2. **Permisos en Windows (Muy importante):**
   Windows a veces arroja el error `Permissions are too open`. Ejecuta estos comandos en PowerShell para ajustar los permisos de la llave:
   ```powershell
   icacls.exe "panaderia-key.pem" /reset
   icacls.exe "panaderia-key.pem" /grant:r "$($env:USERNAME):(R)"
   icacls.exe "panaderia-key.pem" /inheritance:r
   ```
3. Conéctate a la instancia:
   ```powershell
   ssh -i panaderia-key.pem ubuntu@<TU_IP_PUBLICA_EC2>
   ```

---

### PASO 5: Preparar el Entorno en la Instancia EC2

Una vez dentro de la terminal de Ubuntu en EC2, ejecuta los siguientes comandos:

```bash
# 1. Actualizar repositorios
sudo apt update && sudo apt upgrade -y

# 2. Instalar Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs git

# 3. Verificar instalación
node -v   # Debería mostrar v20.x.x
npm -v    # Debería mostrar v10.x.x

# 4. Instalar PM2 para mantener la aplicación viva 24/7
sudo npm install -g pm2
```

---

### PASO 6: Subir el Proyecto a la EC2

Tienes dos alternativas para poner el código en el servidor:

#### Opción A (Recomendada): Vía Git / GitHub
1. Sube tu proyecto a un repositorio privado o público en GitHub.
2. En la terminal de tu EC2 ejecuta:
   ```bash
   git clone <URL_DE_TU_REPOSITORIO> ~/panaderia-emanuel
   cd ~/panaderia-emanuel
   ```

#### Opción B: Subir directamente desde Windows con SCP
Desde tu computadora (en una nueva ventana de PowerShell en la carpeta donde está el proyecto):
```powershell
scp -i path/a/panaderia-key.pem -r "c:\Users\Emmanuel\Desktop\Panaderia\panaderia-emanuel(1)" ubuntu@<TU_IP_PUBLICA_EC2>:~/panaderia-emanuel
```

---

### PASO 7: Configuración y Arranque del Sistema

En la terminal de la EC2:

1. **Compilar el frontend de React:**
   ```bash
   cd ~/panaderia-emanuel/frontend
   npm install
   npm run build
   ```
   *(Esto creará la carpeta `frontend/dist` con todos los archivos estáticos listos).*

2. **Configurar el backend:**
   ```bash
   cd ~/panaderia-emanuel/backend
   npm install
   nano .env
   ```
   Coloca tus credenciales reales de AWS RDS:
   ```ini
   PORT=3000
   DB_HOST=panaderia-emanuel-db.cxxxxxx.us-east-1.rds.amazonaws.com
   DB_PORT=3306
   DB_USER=admin
   DB_PASSWORD=tu_contraseña_de_rds
   DB_NAME=panaderia_emanuel
   DB_SSL=false
   ADMIN_PASSWORD=admin123
   ```
   *(Presiona `Ctrl + O` luego `Enter` para guardar, y `Ctrl + X` para salir).*

3. **Inicializar y poblar la Base de Datos:**
   Ejecuta el script automático de inicialización:
   ```bash
   npm run db:init
   ```
   > ✅ Este comando creará la base de datos `panaderia_emanuel`, creará las 12 tablas de pedidos y facturación, e insertará el usuario `admin`.
   
   Comprueba el estado con:
   ```bash
   npm run db:check
   ```
   *(Deberás ver: `✓ Conexión correcta`, `✓ Las 12 tablas existen`, `✓ Hay 1 usuario(s)`).*

4. **Arrancar el servidor con PM2 (24 horas al día):**
   ```bash
   pm2 start src/app.js --name panaderia-app
   pm2 save
   pm2 startup
   ```
   *(Copia y pega la línea de comando `sudo env PATH=...` que te indique PM2 para que la app inicie automáticamente si el servidor se reinicia).*

---

### PASO 8: ¡Probar en el Navegador!

Abre tu navegador web y visita:
```text
http://<TU_IP_PUBLICA_EC2>:3000
```
- Verás la interfaz de la Panadería Emanuel con los módulos de **Caja**, **Pedidos**, **Pagos**, **Clientes**, **Productos**, **Facturación** y **Reportes**.
- Todas las operaciones quedarán persistidas de forma segura en tu base de datos **MySQL en AWS RDS**.

---

## 5. (Opcional) Acceder por el Puerto 80 Estándar con Nginx

Si prefieres ingresar directamente con `http://<TU_IP_PUBLICA_EC2>` sin tener que escribir `:3000`:

1. Instala Nginx en la EC2:
   ```bash
   sudo apt install -y nginx
   ```
2. Crea una configuración de Proxy Inverso:
   ```bash
   sudo nano /etc/nginx/sites-available/panaderia
   ```
3. Pega el siguiente contenido:
   ```nginx
   server {
       listen 80;
       server_name _;

       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```
4. Actívalo y reinicia Nginx:
   ```bash
   sudo ln -s /etc/nginx/sites-available/panaderia /etc/nginx/sites-enabled/
   sudo rm -f /etc/nginx/sites-enabled/default
   sudo systemctl restart nginx
   ```
¡Listo! Ahora tu aplicación responderá directamente en el puerto web estándar `80`.
