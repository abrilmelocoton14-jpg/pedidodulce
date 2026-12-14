"use strict";

/* =====================================================================
   CONFIGURACIÓN
   Déjalo vacío para usar el MODO DE PRUEBA (datos guardados solo en este
   navegador). Para usar Supabase, pega la Project URL y la clave pública
   (publishable o anon). NUNCA pegues la secret ni la service_role.
   ===================================================================== */
const SUPABASE_URL = "https://tpcixsmqfkqvqlrfozsl.supabase.co";
const SUPABASE_KEY = "sb_publishable_v5R7i9GyuJecou4qYF5HaQ_fY73cOd4";
const MODO_PRUEBA = !SUPABASE_URL || !SUPABASE_KEY;
