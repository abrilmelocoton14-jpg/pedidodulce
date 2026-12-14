"use strict";

/* =====================================================================
   REGLAS DE NEGOCIO (cálculos que se muestran en pantalla)
   ===================================================================== */
const activo = p => p.estado === "En seguimiento" || p.estado === "Confirmado";
const anulado = p => p.estado === "Cancelado" || p.estado === "Perdido";
const pagado = p => redondo(p.pagos.reduce((s, x) => s + Number(x.monto), 0));
const saldo = p => anulado(p) ? 0 : redondo(p.precio - pagado(p));
const vencido = p => p.estado === "En seguimiento" && p.plazo_adelanto < hoy();
const producto = p => [p.tipo || "Pedido personalizado", p.sabor && "de " + p.sabor.toLowerCase(), p.tamano].filter(Boolean).join(" ");

function urgencia(p) {
  const d = diasHasta(p.fecha_entrega);
  const texto = d < 0 ? "Atrasado" : d === 0 ? "Hoy" : d === 1 ? "Mañana" : `En ${d} días`;
  const color = d <= 0 ? "rojo" : (d <= 2 || p.estado === "En seguimiento") ? "ambar" : "verde";
  return { texto, color };
}

/* línea pequeña que aparece debajo del estado: [texto, clase de CSS] */
function detalleEstado(p) {
  const gris = "", ambar = "det-ambar", rojo = "det-rojo";
  if (p.estado === "En seguimiento") {
    if (vencido(p)) return ["Adelanto vencido", rojo];
    const d = diasHasta(p.plazo_adelanto);
    const plazo = d === 0 ? "plazo vence hoy" : d === 1 ? "plazo vence mañana" : `plazo: ${d} días`;
    return [(pagado(p) ? "Adelanto incompleto" : "Sin adelanto") + " · " + plazo, ambar];
  }
  if (p.estado === "Confirmado") return [saldo(p) ? `Adelanto ${soles(pagado(p))} recibido` : "Pagado por completo", gris];
  if (p.estado === "Entregado") return saldo(p) ? ["Saldo pendiente", ambar] : ["Saldo cobrado", gris];
  if (p.estado === "Cancelado") return [p.motivo_cancelacion ? "Motivo: " + p.motivo_cancelacion : "Sin motivo anotado", gris];
  return ["Plazo de adelanto vencido", gris];
}

/* ---------- fotos de referencia (RF-10) ---------- */
const MAX_FOTOS = 5, MAX_MB = 5;
/* devuelve el motivo del rechazo, o "" si la foto se acepta */
async function errorFoto(archivo) {
  const b = new Uint8Array(await archivo.slice(0, 4).arrayBuffer());   /* los primeros bytes dicen el formato real */
  const jpg = archivo.type === "image/jpeg" && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
  const png = archivo.type === "image/png" && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47;
  if (!jpg && !png) return `${archivo.name}: solo se aceptan fotos JPG o PNG.`;
  if (archivo.size > MAX_MB * 1024 * 1024) return `${archivo.name}: pesa más de ${MAX_MB} MB.`;
  return "";
}
/* separa las fotos que se pueden guardar de las que no */
async function revisarFotos(archivos, libres) {
  const buenas = [], errores = [];
  for (const archivo of archivos) {
    const e = await errorFoto(archivo);
    if (e) errores.push(e);
    else if (buenas.length >= libres) errores.push(`${archivo.name}: cada pedido admite hasta ${MAX_FOTOS} fotos.`);
    else buenas.push(archivo);
  }
  return { buenas, errores };
}
