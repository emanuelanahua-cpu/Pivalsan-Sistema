-- =========================================================
-- Módulo de FACTURACIÓN (PostgreSQL local)
-- Es ADITIVO: no modifica el esquema base y se puede ejecutar
-- varias veces sin problema (CREATE TABLE IF NOT EXISTS).
-- =========================================================

-- Datos extra del cliente que usa la factura (contacto, dirección, email...)
-- Van en tabla aparte para no alterar la tabla clientes del sistema de pedidos.
CREATE TABLE IF NOT EXISTS datos_facturacion_cliente (
    cliente_id INT PRIMARY KEY REFERENCES clientes(id) ON DELETE CASCADE,
    contacto VARCHAR(255),
    cargo VARCHAR(40),
    direccion TEXT,
    ciudad VARCHAR(40),
    pais VARCHAR(40),
    email VARCHAR(80),
    sitio_web VARCHAR(200),
    comentarios TEXT
);

-- Historial de precios: permite aplicar el precio correcto según la fecha de la factura
CREATE TABLE IF NOT EXISTS historial_precios (
    id SERIAL PRIMARY KEY,
    producto_id INT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    precio DECIMAL(10,2) NOT NULL DEFAULT 0,
    fecha DATE NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hist_producto_fecha ON historial_precios (producto_id, fecha);

-- Cabecera de la factura
CREATE TABLE IF NOT EXISTS facturas (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(20),
    estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'
        CHECK (estado IN ('pendiente', 'pagada', 'anulada')),
    fecha_vencimiento DATE NOT NULL,
    cliente_id INT NOT NULL REFERENCES clientes(id),
    subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
    descuento DECIMAL(5,2) NOT NULL DEFAULT 0,   -- porcentaje
    impuesto DECIMAL(5,2) NOT NULL DEFAULT 0,    -- porcentaje (ej. IGV 18)
    total DECIMAL(12,2) NOT NULL DEFAULT 0,
    comentarios TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_facturas_estado_venc ON facturas (estado, fecha_vencimiento);

-- Líneas de la factura
CREATE TABLE IF NOT EXISTS detalle_factura (
    id SERIAL PRIMARY KEY,
    factura_id INT NOT NULL REFERENCES facturas(id) ON DELETE CASCADE,
    producto_id INT NOT NULL REFERENCES productos(id),
    precio_unitario DECIMAL(10,2) NOT NULL DEFAULT 0,
    cantidad DECIMAL(9,2) NOT NULL DEFAULT 1,
    precio DECIMAL(12,2) NOT NULL DEFAULT 0     -- precio_unitario * cantidad
);
