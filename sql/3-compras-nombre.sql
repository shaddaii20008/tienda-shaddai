-- =========================================
-- Nombre opcional para identificar cada compra
-- (ej. "Pedido de snacks octubre")
-- =========================================
alter table compras add column if not exists nombre text;

-- En vez de CREATE OR REPLACE VIEW (que exige que el orden de columnas
-- coincida exactamente con el que ya existe en la base, y seguía dando
-- error porque el orden real ya no coincidía con versiones anteriores),
-- borramos la vista y la creamos de nuevo. Así no importa el orden previo.
drop view if exists historial_compras;

create view historial_compras as
select
  c.id as compra_id,
  c.fecha,
  c.total,
  c.nombre,
  c.nota,
  c.factura_url,
  p.nombre as proveedor_nombre,
  count(dc.id) as cantidad_items
from compras c
left join proveedores p on p.id = c.proveedor_id
left join detalle_compras dc on dc.compra_id = c.id
group by c.id, c.fecha, c.total, c.nombre, c.nota, c.factura_url, p.nombre
order by c.fecha desc;

-- Al borrar la vista se pierden los permisos, hay que volver a otorgarlos
grant select on historial_compras to authenticated;
