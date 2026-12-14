"use strict";

/* =====================================================================
   CONFIGURACIÓN
   Déjalo vacío para usar el MODO DE PRUEBA (datos guardados solo en este
   navegador). Para usar Supabase, pega la Project URL y la clave pública
   (publishable o anon). NUNCA pegues la secret ni la service_role.
   ===================================================================== */
const SUPABASE_URL = "";
const SUPABASE_KEY = "";
const MODO_PRUEBA = !SUPABASE_URL || !SUPABASE_KEY;
