-- =========================================================
-- Datos base tomados de la hoja de control diario (foto Excel):
-- clientes/vendedores (filas) y productos (columnas).
-- Es seguro ejecutarlo varias veces: no duplica registros.
-- Los precios se dejan en 0.00 para que los actualices en Productos.
-- =========================================================

-- Clientes / vendedores (filas de la hoja)
INSERT INTO clientes (nombre)
SELECT v.nombre
FROM (VALUES
  ('Katy'),
  ('Vanesa'),
  ('Yesica'),
  ('Lula'),
  ('Juana Ramos'),
  ('Cinthia'),
  ('Jose Luis'),
  ('Yako'),
  ('Rosa'),
  ('Saturnina'),
  ('Alicia'),
  ('Juanita'),
  ('Victor'),
  ('Roxana'),
  ('Lidia'),
  ('Wido'),
  ('Yola'),
  ('Donas'),
  ('Otros')
) AS v(nombre)
WHERE NOT EXISTS (
  SELECT 1 FROM clientes c WHERE lower(c.nombre) = lower(v.nombre)
);

-- Productos (columnas de la hoja)
INSERT INTO productos (nombre, descripcion, precio, stock)
SELECT p.nombre, 'Registrado desde la hoja de control diario (foto Excel)', 0.00, 0
FROM (VALUES
  ('Keke Grande'),
  ('Keke Pequeño'),
  ('Pan Azul'),
  ('Tostada'),
  ('Chocochispa'),
  ('Mermelada'),
  ('Capibara'),
  ('Rojo'),
  ('Frutado'),
  ('Pio'),
  ('Helada'),
  ('Chancay Petichis'),
  ('Panetón'),
  ('Mini 6')
) AS p(nombre)
WHERE NOT EXISTS (
  SELECT 1 FROM productos pr WHERE lower(pr.nombre) = lower(p.nombre)
);
