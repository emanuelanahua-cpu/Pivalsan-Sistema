-- =========================================================
-- Módulo de OPERACIÓN: retorno de carro, trabajadores y pagos
-- Es ADITIVO e idempotente: se puede ejecutar varias veces.
-- =========================================================

-- Unidades que vienen en una caja (para cargar carros por caja y unidad)
ALTER TABLE productos ADD COLUMN IF NOT EXISTS unidades_por_caja INT NOT NULL DEFAULT 1;

-- Trabajadores: se registra el nombre una sola vez y su función.
-- Sirve para pagos y para asignar repartidores a los carros.
CREATE TABLE IF NOT EXISTS trabajadores (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    funcion VARCHAR(80) NOT NULL DEFAULT 'Repartidor',
    telefono VARCHAR(20),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Pagos hechos a trabajadores (se descuentan de la ganancia semanal)
CREATE TABLE IF NOT EXISTS pagos_trabajadores (
    id SERIAL PRIMARY KEY,
    trabajador_id INT NOT NULL REFERENCES trabajadores(id) ON DELETE CASCADE,
    monto DECIMAL(10,2) NOT NULL CHECK (monto > 0),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    descripcion VARCHAR(255),
    usuario_id INT REFERENCES usuarios(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_pagos_trab_fecha ON pagos_trabajadores (fecha);

-- Carros repartidores, cada uno con su repartidor asignado
CREATE TABLE IF NOT EXISTS carros (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL,
    repartidor_id INT REFERENCES trabajadores(id) ON DELETE SET NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Carga diaria del carro (lo que se lleva por unidad y por caja)
-- El pago de lo vendido se debe al día siguiente de la entrega (fecha_pago).
CREATE TABLE IF NOT EXISTS cargas_carro (
    id SERIAL PRIMARY KEY,
    carro_id INT NOT NULL REFERENCES carros(id) ON DELETE CASCADE,
    repartidor_id INT REFERENCES trabajadores(id) ON DELETE SET NULL,
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    estado VARCHAR(20) NOT NULL DEFAULT 'abierta'
        CHECK (estado IN ('abierta', 'retornada', 'pagada')),
    observaciones VARCHAR(255),
    fecha_pago DATE NOT NULL,          -- fecha límite de pago (día siguiente)
    pagado BOOLEAN NOT NULL DEFAULT FALSE,
    monto_pagado DECIMAL(10,2) NOT NULL DEFAULT 0,
    metodo_pago_id INT REFERENCES metodos_pago(id),
    pagado_en DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_cargas_fecha ON cargas_carro (fecha);
CREATE INDEX IF NOT EXISTS idx_cargas_pago ON cargas_carro (fecha_pago, pagado);

-- Detalle de la carga del carro
CREATE TABLE IF NOT EXISTS carga_detalle (
    id SERIAL PRIMARY KEY,
    carga_id INT NOT NULL REFERENCES cargas_carro(id) ON DELETE CASCADE,
    producto_id INT NOT NULL REFERENCES productos(id),
    cajas INT NOT NULL DEFAULT 0 CHECK (cajas >= 0),
    unidades INT NOT NULL DEFAULT 0 CHECK (unidades >= 0),
    unidades_por_caja INT NOT NULL DEFAULT 1,
    precio_unitario DECIMAL(10,2) NOT NULL DEFAULT 0,
    unidades_retornadas INT NOT NULL DEFAULT 0 CHECK (unidades_retornadas >= 0)
);
CREATE INDEX IF NOT EXISTS idx_carga_detalle_carga ON carga_detalle (carga_id);

-- Acceso propio de cada repartidor a la app (usuario/nombre + clave)
ALTER TABLE trabajadores ADD COLUMN IF NOT EXISTS usuario VARCHAR(80);
ALTER TABLE trabajadores ADD COLUMN IF NOT EXISTS clave_hash VARCHAR(120);
CREATE UNIQUE INDEX IF NOT EXISTS ux_trabajadores_usuario
    ON trabajadores (lower(usuario)) WHERE usuario IS NOT NULL;

-- Repartidor responsable asignado a cada pedido
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS repartidor_id INT REFERENCES trabajadores(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_pedidos_repartidor ON pedidos (repartidor_id);
