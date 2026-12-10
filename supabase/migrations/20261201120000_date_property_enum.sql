-- F11a: tipo de propiedad "Fecha de calendario" (DB-02). Va en su propia migración porque PostgreSQL no deja usar un
-- valor nuevo de un enum en la misma transacción en la que se añade.  date → { "day": 123, "precision": "day" }
alter type public.property_type add value 'date';
