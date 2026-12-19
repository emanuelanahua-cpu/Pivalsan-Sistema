-- =========================================================
-- Base de datos: panaderia_pivalsan (PostgreSQL local)
-- Sistema de gestión de pedidos y pagos - Panadería Pivalsan (Tacna)
-- Se ejecuta desde `npm run db:init` (ya crea la base de datos).
-- =========================================================

-- 1. Usuarios: personal que registra pedidos y cobra
CREATE TABLE IF NOT EXISTS usuarios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    usuario VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    rol VARCHAR(20) NOT NULL DEFAULT 'vendedor' CHECK (rol IN ('admin', 'vendedor')),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Clientes
CREATE TABLE IF NOT EXISTS clientes (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    telefono VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Productos
CREATE TABLE IF NOT EXISTS productos (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    descripcion VARCHAR(255),
    precio DECIMAL(10,2) NOT NULL,
    stock INT NOT NULL DEFAULT 0,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Métodos de pago (catálogo)
CREATE TABLE IF NOT EXISTS metodos_pago (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(40) NOT NULL UNIQUE
);

-- 5. Pedidos (cabecera)
CREATE TABLE IF NOT EXISTS pedidos (
    id SERIAL PRIMARY KEY,
    cliente_id INT NOT NULL REFERENCES clientes(id),
    usuario_id INT NOT NULL REFERENCES usuarios(id),
    fecha_pedido TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_entrega TIMESTAMP,
    estado VARCHAR(20) NOT NULL DEFAULT 'reservado'
        CHECK (estado IN ('reservado', 'en_preparacion', 'entregado', 'cancelado')),
    total DECIMAL(10,2) NOT NULL DEFAULT 0,
    observaciones VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Detalle del pedido (productos y cantidades)
CREATE TABLE IF NOT EXISTS detalle_pedido (
    id SERIAL PRIMARY KEY,
    pedido_id INT NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    producto_id INT NOT NULL REFERENCES productos(id),
    cantidad INT NOT NULL,
    precio_unitario DECIMAL(10,2) NOT NULL,
    subtotal DECIMAL(10,2) NOT NULL
);

-- 7. Pagos: permite VARIOS abonos por pedido (resuelve el problema del cuaderno)
CREATE TABLE IF NOT EXISTS pagos (
    id SERIAL PRIMARY KEY,
    pedido_id INT NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    metodo_pago_id INT NOT NULL REFERENCES metodos_pago(id),
    usuario_id INT NOT NULL REFERENCES usuarios(id),
    monto DECIMAL(10,2) NOT NULL,
    fecha_pago TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 8. Cierre de caja diario: reemplaza el "cuadre a mano" del cuaderno
CREATE TABLE IF NOT EXISTS cierre_caja (
    id SERIAL PRIMARY KEY,
    fecha DATE NOT NULL UNIQUE,
    total_vendido DECIMAL(10,2) NOT NULL DEFAULT 0,
    total_cobrado DECIMAL(10,2) NOT NULL DEFAULT 0,
    total_pendiente DECIMAL(10,2) NOT NULL DEFAULT 0,
    usuario_id INT NOT NULL REFERENCES usuarios(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =========================================================
-- VISTA CLAVE: dice si un pedido está reservado, con adelanto
-- o pagado por completo, sumando todos sus pagos.
-- Esto es exactamente lo que hoy se pierde al tachar en el cuaderno.
-- =========================================================
CREATE OR REPLACE VIEW vista_estado_pedidos AS
SELECT
    p.id AS pedido_id,
    p.cliente_id,
    c.nombre AS cliente,
    p.estado,
    p.total,
    COALESCE(SUM(pg.monto), 0) AS total_pagado,
    (p.total - COALESCE(SUM(pg.monto), 0)) AS saldo,
    CASE
        WHEN COALESCE(SUM(pg.monto), 0) = 0 THEN 'reservado_sin_pago'
        WHEN COALESCE(SUM(pg.monto), 0) < p.total THEN 'adelanto_parcial'
        ELSE 'pagado_completo'
    END AS estado_pago
FROM pedidos p
LEFT JOIN pagos pg ON pg.pedido_id = p.id
LEFT JOIN clientes c ON c.id = p.cliente_id
GROUP BY p.id, p.cliente_id, c.nombre, p.estado, p.total;

-- Datos base
INSERT INTO metodos_pago (nombre) VALUES ('Efectivo'), ('Yape'), ('Plin'), ('Tarjeta')
ON CONFLICT (nombre) DO NOTHING;
