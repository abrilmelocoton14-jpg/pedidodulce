"use strict";

/* =====================================================================
   PIEZAS DE PANTALLA
   ===================================================================== */
const ICONOS = {
  torta: '<path d="M4 21h16"/><path d="M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 17c1.3 1 2.3 1 3.5 0s2.2-1 3.5 0 2.3 1 3.5 0 2.2-1 3.5 0"/><path d="M12 12V8"/><path d="M12 4.5v.5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  tablero: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
  pedidos: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
  clientes: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.2c2.5.3 4.5 2.4 4.5 5.3"/>',
  salir: '<path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3"/><path d="M16 8l4 4-4 4M20 12H9"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cartera: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/>',
  lista: '<path d="M8 6h12M8 12h12M8 18h12M4 6v.01M4 12v.01M4 18v.01"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
  chat: '<path d="M20 11.5a8 8 0 0 1-11.9 7L4 20l1.5-4A8 8 0 1 1 20 11.5z"/>',
  caja: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  equis: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  alerta: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5v.01"/>',
  buscar: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  cerrar: '<path d="M6 6l12 12M18 6L6 18"/>',
  volver: '<path d="M15 6l-6 6 6 6"/>',
  foto: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
  lapiz: '<path d="M4 20l4-1 11-11a2.1 2.1 0 0 0-3-3L5 16l-1 4z"/>',
  bajar: '<path d="M12 4v10M8 10l4 4 4-4M5 19h14"/>'
};
const ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n]}</svg>`;

const ESTADOS = {
  "En seguimiento": ["est-seguimiento","reloj"],
  "Confirmado":     ["est-confirmado","check"],
  "Entregado":      ["est-entregado","caja"],
  "Cancelado":      ["est-cancelado","equis"],
  "Perdido":        ["est-perdido","alerta"]
};
const pastilla = e => `<span class="pastilla ${ESTADOS[e][0]}">${ico(ESTADOS[e][1])}${e}</span>`;
const estadoConDetalle = p => {
  const [texto, clase] = detalleEstado(p);
  return `<div class="col"><span>${pastilla(p.estado)}</span><span class="det ${clase}">${esc(texto)}</span></div>`;
};
const botonWa = (cliente, texto) => {
  const url = enlaceWa(cliente.telefono, texto);
  return url ? `<a class="btn icono" href="${url}" target="_blank" rel="noopener" aria-label="Escribir por WhatsApp a ${esc(cliente.nombre)}">${ico("chat")}</a>`
             : `<button class="btn icono" disabled aria-label="Teléfono no válido">${ico("chat")}</button>`;
};
const cabecera = (titulo, sub) => `<header class="col"><h1>${titulo}</h1><p class="gris">${sub}</p></header>`;
const volver = `<a href="#/pedidos" class="fila negrita g6 sin-linea">${ico("volver")}Volver a pedidos</a>`;

function marco(seccion, contenido) {
  const item = (id, icono, texto) => `<a class="item ${seccion === id ? "activo" : ""}" href="#/${id}">${ico(icono)}${texto}</a>`;
  return `<div class="app">
    <aside class="lado">
      <div class="marca"><span class="logo">${ico("torta")}</span>PedidoDulce</div>
      <a class="btn primario" href="#/nuevo">${ico("mas")}Nuevo pedido</a>
      <nav aria-label="Principal">${item("dashboard","tablero","Dashboard")}${item("pedidos","pedidos","Pedidos")}${item("clientes","clientes","Clientes")}</nav>
      ${MODO_PRUEBA ? '<p class="chico gris">Modo de prueba: los datos solo se guardan en este navegador.</p>' : ""}
      <button class="item salir" data-a="salir">${ico("salir")}Cerrar sesión</button>
    </aside>
    <main>${contenido}</main>
  </div>`;
}

/* ---------- fotos de referencia (RF-10) ---------- */
const miniatura = (url, n, quitar = "") => `<div class="foto">
  <button type="button" class="ver" data-a="ver-foto" data-url="${esc(url)}" aria-label="Ver foto ${n}"><img src="${esc(url)}" alt="Foto ${n} de referencia"></button>
  ${quitar ? `<button type="button" class="quitar" ${quitar} aria-label="Eliminar foto ${n}">${ico("cerrar")}</button>` : ""}</div>`;
const botonAgregarFoto = () => `<label class="foto nueva">${ico("mas")}Agregar foto<input type="file" accept="image/jpeg,image/png" multiple data-foto></label>`;
const AYUDA_FOTOS = "Hasta 5 fotos JPG o PNG, de máximo 5 MB cada una. En el celular puedes usar la cámara o la galería.";

/* formulario: las fotos ya guardadas y las que se subirán al guardar */
function fotosFormulario(id) {
  const guardadas = id ? fotos.lista : [];
  const total = guardadas.length + ui.nuevas.length;
  return guardadas.map((f, i) => miniatura(f.url, i + 1)).join("")
    + ui.nuevas.map((f, i) => miniatura(f.url, guardadas.length + i + 1, `data-a="quitar-nueva" data-id="${i}"`)).join("")
    + (total < MAX_FOTOS ? botonAgregarFoto() : "");
}
function seccionFotos(p) {
  const editable = activo(p), n = fotos.lista.length;
  return `<section class="caja">
    <div class="fila entre"><h2>Fotos de referencia</h2><span class="chico gris">${n} de ${MAX_FOTOS} fotos</span></div>
    ${fotos.error ? `<p class="error">No se pudieron cargar las fotos: ${esc(fotos.error)}</p>` : ""}
    <div class="fila">${fotos.lista.map((f, i) => miniatura(f.url, i + 1, editable ? `data-a="borrar-foto" data-id="${f.id}"` : "")).join("")}
      ${editable && n < MAX_FOTOS ? botonAgregarFoto() : ""}</div>
    <p class="chico gris">${editable ? AYUDA_FOTOS : n ? "Este pedido ya no se puede editar." : "Este pedido no tiene fotos."}</p>
  </section>`;
}
