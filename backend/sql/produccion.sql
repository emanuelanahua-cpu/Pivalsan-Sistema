-- =========================================================
-- Módulo de PRODUCCIÓN (stock por día)
-- Es ADITIVO: se puede ejecutar varias veces sin problema.
-- Cada fila es una cantidad producida de un producto en una fecha;
-- al registrarla, esa cantidad se suma al stock del producto.
-- =========================================================

CREATE TABLE IF NOT EXISTS produccion (
    id SERIAL PRIMARY KEY,
    producto_id INT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    cantidad INT NOT NULL CHECK (cantidad > 0),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    usuario_id INT REFERENCES usuarios(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_produccion_fecha ON produccion (fecha);
CREATE INDEX IF NOT EXISTS idx_produccion_producto_fecha ON produccion (producto_id, fecha);
