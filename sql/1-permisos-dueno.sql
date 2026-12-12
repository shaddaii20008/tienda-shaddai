-- =========================================
-- PASO 1 (hazlo primero): darle a TU usuario los permisos de
-- Inventario y Conteo. Sin esto, guardar productos/combos o
-- "Enviar a inventario" da error de seguridad (RLS).
--
-- Cambia TU_CORREO_AQUI por el correo con el que inicias sesion
-- en el sistema (dejalo entre comillas simples) y ejecuta TODO.
-- =========================================
update perfiles
set permisos = coalesce(permisos, '{}'::jsonb) || '{"inventario": true, "conteo": true}'::jsonb
where id = (select id from auth.users where email = 'TU_CORREO_AQUI');

-- Comprobacion: debe mostrar inventario = true y conteo = true
select u.email,
       p.permisos->'inventario' as inventario,
       p.permisos->'conteo' as conteo
from perfiles p
join auth.users u on u.id = p.id
order by u.email;
