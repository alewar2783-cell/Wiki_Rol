// EL CLIENTE DE SUPABASE: el "teléfono" con el que la página habla con la base de datos.
//
// Necesita dos datos:
//   - la DIRECCIÓN de tu Supabase (en tu PC: http://127.0.0.1:54321)
//   - una LLAVE PÚBLICA (publishable key): identifica a la app, pero NO da permisos especiales.
//     Lo que se puede leer o escribir lo deciden las reglas RLS de la base de datos.
//
// Esos datos NO se escriben aquí: se leen del archivo .env.local (variables de entorno).
// Así, el mismo código sirve para tu PC y para internet, cambiando solo ese archivo.
// En Vite, solo las variables que empiezan con VITE_ llegan al navegador.

import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const llavePublica = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// "export" permite usar este cliente desde otros archivos con "import"
export const supabase = createClient(url, llavePublica);
