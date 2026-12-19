# Documentación Técnica — Sistema de Pedidos y Pagos, Panadería Pivalsan

## 1. Contexto y problema
La panadería Pivalsan (Tacna) vende todos los días y actualmente registra los
pedidos en un cuaderno físico. Al cerrar el día, el personal solo **tacha**
lo vendido, sin dejar constancia de si el cliente pagó completo, dejó un
adelanto, o únicamente hizo una reserva. Esto genera pérdidas de información
al cuadrar caja y dificulta cobrar lo pendiente.

## 2. Arquitectura de la solución
```mermaid
flowchart LR
    A[Icono de escritorio] --> B[iniciar.sh]
    B --> C[(PostgreSQL local :5432)]
    B --> D["Node.js + Express :3000\nAPI REST + React (dist)"]
    E[Personal de venta\nnavegador] -->|HTTP :3000| D
    D -->|pg, puerto 5432| C
```
- **Frontend (React + Vite)**: interfaz con pestañas para Caja, Pedidos,
  Pagos, Clientes, Productos, Facturas, Reportes de facturas y Precios. Se
  compila (`npm run build`) y su resultado estático lo sirve el mismo Express.
- **Backend (Node.js + Express)**: expone la API REST bajo `/api/...` que
  recibe pedidos, pagos y entrega reportes de caja.
- **PostgreSQL local**: persiste toda la información en la misma computadora,
  dentro del volumen Docker `panaderia_pgdata`. Reemplaza al cuaderno físico.
- **Acceso tipo aplicación**: `iniciar.sh` enciende la base de datos y el
  servidor, espera a que respondan y abre el navegador. El instalador crea el
  icono en el escritorio y en el menú de aplicaciones.
- Ya no se depende de AWS (RDS/EC2): todo funciona sin internet.

## 3. Modelo entidad-relación (8 tablas)
```mermaid
erDiagram
    CLIENTES ||--o{ PEDIDOS : realiza
    USUARIOS ||--o{ PEDIDOS : registra
    USUARIOS ||--o{ PAGOS : cobra
    USUARIOS ||--o{ CIERRE_CAJA : cierra
    PEDIDOS ||--o{ DETALLE_PEDIDO : contiene
    PRODUCTOS ||--o{ DETALLE_PEDIDO : incluido_en
    PEDIDOS ||--o{ PAGOS : recibe
    METODOS_PAGO ||--o{ PAGOS : usado_en
```

La pieza central es la relación **1 pedido → N pagos**: un mismo pedido
puede tener varios abonos (por ejemplo S/10 hoy, S/20 mañana). La vista SQL
`vista_estado_pedidos` suma esos abonos y determina automáticamente si el
pedido está:
- `reservado_sin_pago` (total pagado = 0)
- `adelanto_parcial` (0 < pagado < total)
- `pagado_completo` (pagado = total)

Esto es exactamente la información que hoy se pierde al tachar en el
cuaderno.

## 4. Configuración local (resumen)

| Recurso | Configuración |
|---|---|
| PostgreSQL | 16 Alpine en Docker, puerto `5432`, volumen persistente |
| Base de datos | `panaderia_pivalsan`, usuario `panaderia` (configurable en `.env`) |
| Zona horaria | `America/Lima` (para que la caja del día coincida con la fecha real) |
| Backend | Node.js 18+, Express en `:3000`, sirve también el frontend |
| Acceso | Icono de escritorio / menú de aplicaciones → `iniciar.sh` |
| Instalación | `./instalar.sh` (dependencias, base, tablas y acceso directo) |

Las instrucciones completas están en `README.md`.

## 5. Justificación del valor para el contexto local
Tacna es una ciudad con alto movimiento comercial diario (comercio formal e
informal, alta rotación de clientes fronterizos y locales). Para un negocio
como una panadería, que vende y recibe encargos todos los días, la falta de
un registro digital de pagos genera:
- Encargos que se entregan sin haber sido cobrados por completo.
- Discusiones con clientes sobre cuánto habían adelantado.
- Cuadres de caja poco confiables al final del día.

Digitalizar este proceso con un sistema web local (que se abre como una
app con un icono y no depende de internet) permite conservar el estado de
caja aunque se cierre el navegador, evita depender de un cuaderno que se
puede perder o dañar, y sienta una base que luego se puede extender a otros
negocios similares de Tacna (varias panaderías, pastelerías o negocios de
encargos comparten exactamente este mismo problema).

## 6. Evidencias de funcionamiento
Capturas sugeridas: instalación terminada, icono de escritorio, pedido
creado, pago parcial vs. pagado completo, factura generada y cuadre de caja
del día.

## 7. Módulo de facturación
Se agregó la facturación a la misma arquitectura React + Express + PostgreSQL,
de forma **aditiva**: las 8 tablas
originales no se modifican y se agregan 4 nuevas (12 en total).

Tablas nuevas: `datos_facturacion_cliente`, `historial_precios`, `facturas` y
`detalle_factura`. Se reutilizan `clientes` y `productos`.

```mermaid
erDiagram
    CLIENTES ||--o| DATOS_FACTURACION_CLIENTE : amplia
    CLIENTES ||--o{ FACTURAS : recibe
    FACTURAS ||--o{ DETALLE_FACTURA : contiene
    PRODUCTOS ||--o{ DETALLE_FACTURA : facturado_en
    PRODUCTOS ||--o{ HISTORIAL_PRECIOS : tiene
```

Reglas de negocio:
- `total = subtotal × (1 − descuento/100) × (1 + impuesto/100)`, calculado en
  el servidor dentro de una transacción (cabecera + líneas).
- El precio de cada línea se sugiere según el **historial de precios** vigente
  a la fecha de la factura; registrar un precio actualiza el precio actual del
  producto.
- Reportes de facturas pendientes: vencidas (antes del mes actual), del mes,
  próximas (mes siguiente), por cliente y por año.
- Impresión de la factura desde el navegador, con el monto en letras.

Interfaz en español, moneda en soles (S/), estados `pendiente/pagada/anulada`
y una sola plantilla de impresión. Los usuarios se gestionan con la tabla
`usuarios` de la panadería.
