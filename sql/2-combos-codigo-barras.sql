-- =========================================
-- Código de barras propio para combos/paquetes
-- (distinto al del producto individual, pero descuenta del mismo stock)
-- =========================================
alter table combos_producto add column if not exists codigo_barras text;

-- Único cuando tiene valor (permite varios combos sin código, NULL no choca)
create unique index if not exists idx_combos_producto_codigo_barras
  on combos_producto (codigo_barras)
  where codigo_barras is not null;
