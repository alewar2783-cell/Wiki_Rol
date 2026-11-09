-- F8a: el tipo de propiedad «audio». Va solo en su archivo: Postgres no deja usar un valor de enum
-- recién creado en la misma transacción (mismo caso que 20261028120000_property_types.sql).
alter type public.property_type add value 'audio';
