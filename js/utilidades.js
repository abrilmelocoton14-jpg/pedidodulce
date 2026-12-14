"use strict";

/* =====================================================================
   FECHAS, DINERO Y TEXTO
   Las fechas se manejan como texto "2026-11-27" y "2026-11-27T18:00".
   ===================================================================== */
const DIAS = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const dos = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const aFecha = t => { const [a, m, d] = t.slice(0, 10).split("-").map(Number); return new Date(a, m - 1, d); };
const hoy = () => iso(new Date());
const sumarDias = (t, n) => { const d = aFecha(t); d.setDate(d.getDate() + n); return iso(d); };
const diasHasta = t => Math.round((aFecha(t) - aFecha(hoy())) / 86400000);
const may = t => t.charAt(0).toUpperCase() + t.slice(1);
const fCorta = t => { const d = aFecha(t); return `${may(DIAS[d.getDay()].slice(0, 3))} ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
const fMedia = t => { const d = aFecha(t); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
const fLarga = t => { const d = aFecha(t); return `${may(DIAS[d.getDay()])} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
const hora = t => { const [h, m] = t.slice(11, 16).split(":").map(Number); return `${h % 12 || 12}:${dos(m)} ${h < 12 ? "am" : "pm"}`; };
const soles = n => "S/ " + Number(n).toFixed(2);
const redondo = n => Math.round(n * 100) / 100;
const codigo = id => "PD-" + String(id).padStart(4, "0");
const sinTildes = t => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/* esc() evita que lo que escribe la usuaria se interprete como HTML */
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
/* devuelve "+51 9XX XXX XXX" o null si el teléfono no es válido */
function telefonoValido(t) {
  let n = String(t).replace(/[\s()+-]/g, "");
  if (n.length === 11 && n.startsWith("51")) n = n.slice(2);
  return /^9\d{8}$/.test(n) ? `+51 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : null;
}
const enlaceWa = (tel, texto) => {
  const t = telefonoValido(tel);
  return t ? `https://wa.me/${t.replace(/\D/g, "")}${texto ? "?text=" + encodeURIComponent(texto) : ""}` : null;
};
