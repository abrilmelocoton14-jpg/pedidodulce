"use strict";

/* =====================================================================
   PANTALLAS
   ===================================================================== */
let BD = { clientes: [], pedidos: [] };
let borrador = null;   /* pedido a medio llenar mientras se crea un cliente */
let fotos = null;      /* fotos del pedido que se está viendo */
const ui = { vista: "lista", dia: null, q: "", desde: "", hasta: "", estado: "Todos", buscarCli: "", form: null, panel: "", plantilla: null, nuevas: [] };
const cli = id => BD.clientes.find(c => c.id === id);
const porEntrega = (a, b) => a.fecha_entrega.localeCompare(b.fecha_entrega);

/* ---------- 6.1 Inicio de sesión ---------- */
function pantallaLogin() {
  return `<div class="login">
    ${[1,2,3,4].map(n => `<div aria-hidden="true" class="bola bola${n}"></div>`).join("")}
    <form id="f-login">
      <div class="col centrado g12">
        <div class="logo">${ico("torta")}</div><h1>PedidoDulce</h1><p class="gris">Gestor de pedidos para repostería</p>
      </div>
      <div class="col"><label for="correo">Correo electrónico</label><input id="correo" type="email" required placeholder="tucorreo@ejemplo.com" autocomplete="username"></div>
      <div class="col"><label for="clave">Contraseña</label><input id="clave" type="password" required placeholder="Tu contraseña" autocomplete="current-password"></div>
      <div id="err-login" class="error oculto" role="alert">Correo o contraseña incorrectos. Inténtalo de nuevo.</div>
      <button class="btn primario">Ingresar</button>
      <p class="chico gris centrado">${MODO_PRUEBA ? "Modo de prueba: entra con cualquier correo y contraseña." : "Acceso exclusivo para la repostera."}</p>
    </form>
  </div>`;
}

/* ---------- 6.2 Dashboard ---------- */
function pantallaDashboard() {
  const activos = BD.pedidos.filter(activo).sort(porEntrega);
  const deDia = n => activos.filter(p => diasHasta(p.fecha_entrega) === n);
  const hoyL = deDia(0), manL = deDia(1);
  const porVencer = activos.filter(p => p.estado === "En seguimiento" && diasHasta(p.plazo_adelanto) <= 1);
  const total = l => l.reduce((s, p) => s + saldo(p), 0);
  const nombres = l => l.map(p => `${esc(cli(p.cliente_id).nombre)} · ${hora(p.fecha_entrega)}`).join("<br>") || "Sin entregas";
  const tarjeta = (t, cifra, sub) => `<div class="tarjeta"><div class="chico negrita gris">${t}</div><div class="cifra">${cifra}</div><div class="chico">${sub}</div></div>`;
  const indicador = (icono, color, t, cifra) => `<div class="indicador"><div class="cuadro ${color}">${ico(icono)}</div><div><div class="chico negrita gris">${t}</div><div class="cifra">${cifra}</div></div></div>`;

  const alertas = activos.filter(vencido).map(p => {
    const c = cli(p.cliente_id);
    const puedeAmpliar = p.fecha_entrega.slice(0, 10) >= hoy();
    return `<section class="caja aviso-plazo">
      <div class="fila entre">
        <span class="cuadro peligro">${ico("alerta")}</span>
        <div class="col texto-aviso">
          <h3>Plazo de adelanto vencido</h3>
          <div>${esc(c.nombre)} · ${codigo(p.id)} · ${esc(producto(p))}. El plazo venció el ${fLarga(p.plazo_adelanto).toLowerCase()}; la entrega es el ${fLarga(p.fecha_entrega).toLowerCase()} a las ${hora(p.fecha_entrega)}.</div>
          <div class="chico gris">Tú decides qué hacer: el sistema no cambia el estado por sí solo.</div>
        </div>
        <div class="fila">
          <button class="btn primario" data-a="adelanto" data-id="${p.id}">Registrar adelanto</button>
          <button class="btn" data-a="abrir-plazo" data-id="${p.id}" ${puedeAmpliar ? "" : "disabled"}>Ampliar plazo</button>
          <button class="btn borde" data-a="perdido" data-id="${p.id}">Marcar como perdido</button>
        </div>
      </div>
      ${ui.panel === "plazo" + p.id ? `<form class="fila" id="f-plazo" data-id="${p.id}">
        <label for="nuevo-plazo">Nueva fecha límite</label>
        <input id="nuevo-plazo" type="date" required class="corto" min="${hoy()}" max="${p.fecha_entrega.slice(0, 10)}" value="${[sumarDias(hoy(), 3), p.fecha_entrega.slice(0, 10)].sort()[0]}">
        <button class="btn primario">Guardar plazo</button></form>` : ""}
    </section>`;
  }).join("");

  return marco("dashboard", `
    ${cabecera("Dashboard", fLarga(hoy()))}
    <section class="caja pendientes">
      <h2>Pendientes al ingresar</h2>
      ${hoyL.length || manL.length || porVencer.length ? "" : "<p>No tienes pendientes por ahora.</p>"}
      <div class="fila estirar">
        ${tarjeta("Entregas de hoy", hoyL.length, nombres(hoyL))}
        ${tarjeta("Entregas de mañana", manL.length, nombres(manL))}
        ${tarjeta("Adelantos por vencer o vencidos", porVencer.length, porVencer.map(p => {
          const d = diasHasta(p.plazo_adelanto);
          return `${esc(cli(p.cliente_id).nombre)} ${d < 0 ? "ya venció" : d === 0 ? "vence hoy" : "vence mañana"}`;
        }).join(" · ") || "Ninguno")}
        ${tarjeta("Saldos por cobrar", soles(total([...hoyL, ...manL])), "De las entregas de hoy y mañana")}
      </div>
    </section>
    ${alertas}
    <section class="fila g16" aria-label="Indicadores">
      ${indicador("calendario","rosa","Pedidos de hoy", hoyL.length)}
      ${indicador("reloj","lila","Pedidos en seguimiento", activos.filter(p => p.estado === "En seguimiento").length)}
      ${indicador("cartera","menta","Saldo por cobrar", soles(total(BD.pedidos)))}
    </section>
    <section class="caja">
      <div class="fila entre">
        <h2>Próximos pedidos</h2>
        <div class="selector" role="group" aria-label="Cambiar vista">
          <button class="btn ${ui.vista === "lista" ? "on" : ""}" data-a="vista" data-v="lista">${ico("lista")}Lista</button>
          <button class="btn ${ui.vista === "cal" ? "on" : ""}" data-a="vista" data-v="cal">${ico("calendario")}Calendario</button>
        </div>
      </div>
      <div class="fila chico">
        ${[["rojo","Rojo: entrega hoy o atrasada"],["ambar","Ámbar: entrega en 2 días o menos, o sin adelanto"],["verde","Verde: confirmado con más de 2 días"]]
          .map(([c, t]) => `<span class="fila g8 sin-salto"><span class="punto ${c}"></span>${t}</span>`).join("")}
      </div>
      ${ui.vista === "lista" ? listaProximos(activos) : calendario(activos)}
    </section>`);
}

function listaProximos(activos) {
  if (!activos.length) return '<p class="gris">No tienes pedidos pendientes.</p>';
  return `<div class="tabla t-dash">
    <div class="tr th"><div>Urgencia</div><div>Pedido</div><div>Entrega</div><div>Estado</div><div>Saldo</div><div></div></div>
    ${activos.map(p => {
      const u = urgencia(p), c = cli(p.cliente_id);
      return `<div class="tr">
        <div><span class="pastilla urg-${u.color}"><span class="punto ${u.color}"></span>${u.texto}</span></div>
        <div class="col"><a class="nombre" href="#/pedido/${p.id}">${esc(c.nombre)}</a><span class="chico gris">${codigo(p.id)} · ${esc(producto(p))}</span></div>
        <div class="col"><b>${fCorta(p.fecha_entrega)}</b><span class="chico gris">${hora(p.fecha_entrega)}</span></div>
        ${estadoConDetalle(p)}
        <b>${soles(saldo(p))}</b>
        <div>${botonWa(c, textoWa(p))}</div>
      </div>`;
    }).join("")}
  </div>`;
}

/* dos semanas, empezando el lunes de la semana actual */
function calendario(activos) {
  const lunes = sumarDias(hoy(), -((aFecha(hoy()).getDay() + 6) % 7));
  const sel = ui.dia || hoy();
  const dias = Array.from({ length: 14 }, (_, i) => sumarDias(lunes, i));
  const mes = t => may(MESES[aFecha(t).getMonth()]);
  const titulo = (mes(dias[0]) === mes(dias[13]) ? mes(dias[0]) : `${mes(dias[0])} – ${mes(dias[13]).toLowerCase()}`) + " " + aFecha(dias[13]).getFullYear();
  const delDia = t => activos.filter(p => p.fecha_entrega.startsWith(t));
  return `<b>${titulo}</b>
    <div class="tabla"><div class="semana nombres chico negrita gris">${["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"].map(d => `<div>${d}</div>`).join("")}</div>
    <div class="semana">${dias.map(t => {
      const n = delDia(t).length, d = aFecha(t).getDate();
      return `<button class="dia ${t < hoy() ? "pasado" : ""} ${t === hoy() ? "hoy" : ""} ${t === sel ? "sel" : ""}" data-a="dia" data-v="${t}" aria-label="${fLarga(t)}, ${n} pedidos">
        <span>${d === 1 ? fMedia(t) : d} ${t === hoy() ? '<span class="pastilla largo marca-hoy">Hoy</span>' : ""}</span>
        ${n ? `<span class="pastilla cuenta">${n}<span class="largo">${n === 1 ? "pedido" : "pedidos"}</span></span>` : ""}
      </button>`;
    }).join("")}</div></div>
    <div class="panel"><h3>Pedidos del ${fCorta(sel)}</h3>
      ${delDia(sel).map(p => `<a class="pago fila enlace-limpio" href="#/pedido/${p.id}">
        <b>${hora(p.fecha_entrega)}</b><span class="crece">${esc(cli(p.cliente_id).nombre)} · ${esc(producto(p))}</span>${pastilla(p.estado)}</a>`).join("") || '<p class="gris">No hay pedidos para este día.</p>'}
    </div>`;
}

/* ---------- 6.3 Listado de pedidos ---------- */
function pantallaPedidos() {
  const campo = (id, texto, tipo, valor, extra = "") => `<div class="col crece"><label for="${id}">${texto}</label>${id === "q" ? `<div class="lupa">${ico("buscar")}<input id="${id}" type="${tipo}" value="${esc(valor)}" ${extra}></div>` : `<input id="${id}" type="${tipo}" value="${esc(valor)}" ${extra}>`}</div>`;
  return marco("pedidos", `
    ${cabecera("Pedidos", "Todos tus pedidos personalizados, del más reciente al más antiguo.")}
    <section class="caja" aria-label="Filtros">
      <div class="fila abajo">
        ${campo("q", "Buscar por cliente", "search", ui.q, 'placeholder="Nombre del cliente"')}
        ${campo("desde", "Entrega desde", "date", ui.desde)}
        ${campo("hasta", "Entrega hasta", "date", ui.hasta)}
        <button class="btn" data-a="limpiar">Limpiar filtros</button>
      </div>
      <div class="fila g8" role="group" aria-label="Filtrar por estado">
        ${["Todos", ...Object.keys(ESTADOS)].map(e => `<button class="btn chip ${ui.estado === e ? "on" : ""}" data-a="estado" data-v="${e}">${e}<b>${BD.pedidos.filter(p => e === "Todos" || p.estado === e).length}</b></button>`).join("")}
      </div>
    </section>
    <section class="caja" id="resultados">${resultados()}</section>`);
}
function resultados() {
  const filas = BD.pedidos
    .filter(p => ui.estado === "Todos" || p.estado === ui.estado)
    .filter(p => sinTildes(cli(p.cliente_id).nombre).includes(sinTildes(ui.q)))
    .filter(p => (!ui.desde || p.fecha_entrega.slice(0, 10) >= ui.desde) && (!ui.hasta || p.fecha_entrega.slice(0, 10) <= ui.hasta))
    .sort((a, b) => b.id - a.id);
  return `<div class="tabla t-ped">
    <div class="tr th"><div>Pedido</div><div>Entrega</div><div>Estado</div><div>Precio</div><div>Saldo</div><div></div></div>
    ${filas.map(p => {
      const c = cli(p.cliente_id);
      return `<div class="tr">
        <div class="col"><span class="nombre">${esc(c.nombre)}</span><span class="chico gris">${codigo(p.id)} · ${esc(producto(p))}</span></div>
        <div class="col"><b>${fCorta(p.fecha_entrega)}</b><span class="chico gris">${hora(p.fecha_entrega)}</span></div>
        ${estadoConDetalle(p)}
        <b>${soles(p.precio)}</b><b>${anulado(p) ? "—" : soles(saldo(p))}</b>
        <div class="fila g8 sin-salto">${botonWa(c, textoWa(p))}<a class="btn borde" href="#/pedido/${p.id}" aria-label="Ver detalle del pedido ${codigo(p.id)}">Ver</a></div>
      </div>`;
    }).join("")}
  </div>
  <p class="chico gris">Mostrando ${filas.length} de ${BD.pedidos.length} pedidos</p>`;
}

/* ---------- 6.4 Nuevo pedido y edición ---------- */
function pantallaFormulario(id) {
  const p = id ? BD.pedidos.find(x => x.id === id) : null;
  if (id && (!p || !activo(p))) { location.hash = "#/pedidos"; return ""; }
  if (borrador && borrador.id !== id) { borrador = null; ui.nuevas = []; }
  const v = borrador ? borrador : p
    ? { ...p, fecha: p.fecha_entrega.slice(0, 10), hora: p.fecha_entrega.slice(11, 16) }
    : { plazo_adelanto: sumarDias(hoy(), 3) };
  const campo = (n, texto, tipo, extra = "", ayuda = "") => `<div class="col crece" id="c-${n}"><label for="${n}">${texto}</label><input id="${n}" name="${n}" type="${tipo}" value="${esc(v[n])}" ${extra}>${ayuda}<div class="error oculto" role="alert"></div></div>`;
  const area = (n, texto, ph) => `<div class="col"><label for="${n}">${texto}</label><textarea id="${n}" name="${n}" placeholder="${ph}">${esc(v[n])}</textarea></div>`;
  const opciones = (lista, valor) => lista.map(([k, t]) => `<option value="${esc(k)}" ${String(valor) === String(k) ? "selected" : ""}>${esc(t)}</option>`).join("");
  return marco("pedidos", `
    <header class="col">${volver}<h1>${p ? "Editar " + codigo(p.id) : "Nuevo pedido"}</h1>
      <p class="gris">Los campos con * son obligatorios. El pedido se guarda como «En seguimiento» hasta recibir al menos el 50 % de adelanto.</p></header>
    <form class="formulario" id="f-pedido" data-id="${id || ""}" novalidate>
      <section class="caja"><h2>Cliente y entrega</h2>
        <div class="col" id="c-cliente_id"><label for="cliente_id">Cliente *</label>
          <select id="cliente_id" name="cliente_id">${opciones([["", "Elige un cliente"], ...[...BD.clientes].sort((a, b) => a.nombre.localeCompare(b.nombre)).map(c => [c.id, c.nombre])], v.cliente_id || "")}</select>
          <div class="error oculto" role="alert"></div>
          <div class="chico gris">¿No está en la lista? <a href="#/clientes" data-a="crear-cliente" class="negrita">Crear cliente nuevo</a></div>
        </div>
        <div class="fila arriba">${campo("fecha", "Fecha de entrega *", "date")}${campo("hora", "Hora de entrega *", "time")}</div>
      </section>
      <section class="caja"><h2>Precio y adelanto</h2>
        <div class="campo-medio">${campo("precio", "Precio cotizado (S/) *", "text", 'inputmode="decimal" placeholder="0.00"')}</div>
        <div class="fila">
          <div class="resumen-precio"><div class="chico negrita gris">Adelanto sugerido (50 %)</div><div class="cifra" id="v-adelanto"></div></div>
          <div class="resumen-precio"><div class="chico negrita gris">Saldo pendiente</div><div class="cifra" id="v-saldo" data-pagado="${p ? pagado(p) : 0}"></div></div>
        </div>
        <div class="campo-medio">${campo("plazo_adelanto", "Fecha límite para recibir el adelanto", "date", "", '<div class="chico gris">Sugerida: 3 días desde hoy. Puedes cambiarla, pero no puede ser posterior a la entrega.</div>')}</div>
        <div class="fila chico"><b>${p ? "Estado actual:" : "Estado al guardar:"}</b>${pastilla(p ? p.estado : "En seguimiento")}</div>
      </section>
      <section class="caja"><div><h2>Personalización</h2><p class="chico gris">Todos estos campos son opcionales.</p></div>
        <div class="fila">
          <div class="col crece"><label for="tipo">Tipo de producto</label><select id="tipo" name="tipo">${opciones([["", "Elige un tipo"], ...["Torta","Cupcakes","Alfajores","Otro"].map(t => [t, t])], v.tipo || "")}</select></div>
          ${campo("sabor", "Sabor", "text", 'placeholder="Ej.: chocolate"')}${campo("tamano", "Tamaño", "text", 'placeholder="Ej.: 20 cm"')}
        </div>
        ${campo("relleno", "Relleno", "text", 'placeholder="Ej.: manjar blanco"')}
        ${area("diseno", "Descripción del diseño", "Colores, decoración, figuras…")}
        ${campo("dedicatoria", "Dedicatoria", "text", 'placeholder="Texto que irá sobre el pedido"')}
        ${area("notas", "Alergias o notas", "Alergias, restricciones u otras indicaciones")}
      </section>
      <section class="caja"><div><h2>Fotos de referencia</h2><p class="chico gris">${AYUDA_FOTOS}${p ? " Para eliminar una foto guardada, usa el detalle del pedido." : ""}</p></div>
        <div class="fila" id="fotos-form">${fotosFormulario(id)}</div></section>
      <div class="fila derecha"><a class="btn" href="#/${p ? "pedido/" + p.id : "pedidos"}">Cancelar</a><button class="btn primario">Guardar pedido</button></div>
    </form>`);
}
/* adelanto sugerido y saldo, mientras se escribe el precio */
function calcularPrecio() {
  const caja = document.getElementById("v-saldo");
  if (!caja) return;
  const n = Number(document.getElementById("precio").value.replace(",", "."));
  const ok = n > 0;
  document.getElementById("v-adelanto").textContent = soles(ok ? n / 2 : 0);
  const yaPagado = Number(caja.dataset.pagado);
  caja.textContent = soles(ok ? Math.max(0, n - (yaPagado || n / 2)) : 0);
}
async function guardarFormulario(form) {
  const id = Number(form.dataset.id) || null;
  const v = Object.fromEntries(new FormData(form));
  const precio = redondo(Number(v.precio.replace(",", ".")));
  const original = id && BD.pedidos.find(x => x.id === id);
  const entrega = v.fecha && v.hora ? `${v.fecha}T${v.hora}` : "";
  const ahora = `${hoy()}T${new Date().toTimeString().slice(0, 5)}`;
  const cambioEntrega = !original || original.fecha_entrega.slice(0, 16) !== entrega;
  const errores = {
    cliente_id: v.cliente_id ? "" : "Elige un cliente o crea uno nuevo.",
    fecha: entrega && !(cambioEntrega && entrega < ahora) ? "" : "Indica la fecha y la hora de entrega. No pueden ser anteriores a la actual.",
    precio: !v.precio.trim() ? "Escribe el precio cotizado." : !(precio > 0) ? "El precio debe ser mayor que 0."
      : original && precio < pagado(original) ? "El precio no puede ser menor que lo ya pagado." : "",
    plazo_adelanto: !v.plazo_adelanto ? "Indica la fecha límite del adelanto." : entrega && v.plazo_adelanto > v.fecha ? "No puede ser posterior a la entrega." : ""
  };
  for (const [n, texto] of Object.entries(errores)) {
    const caja = document.getElementById("c-" + n);
    caja.classList.toggle("mal", !!texto);
    const e = caja.querySelector(".error");
    e.textContent = texto; e.classList.toggle("oculto", !texto);
  }
  if (Object.values(errores).some(Boolean)) return document.querySelector(".mal").scrollIntoView({ behavior: "smooth" });
  const pedido = { cliente_id: Number(v.cliente_id), fecha_entrega: entrega, precio, plazo_adelanto: v.plazo_adelanto };
  for (const n of ["tipo","sabor","tamano","relleno","diseno","dedicatoria","notas"]) pedido[n] = v[n].trim();
  if (id) pedido.id = id;
  const nuevoId = await datos.guardarPedido(pedido);
  borrador = null;
  const pendientes = ui.nuevas, fallos = [];
  ui.nuevas = [];
  if (pendientes.length) aviso("Pedido guardado. Subiendo fotos…");
  for (const f of pendientes) {
    try { await datos.subirFoto(nuevoId, f.archivo); }
    catch (e) { fallos.push(e.message); }
  }
  fotos = null;
  if (fallos.length) aviso(`El pedido se guardó, pero no se subieron ${fallos.length} foto(s): ${fallos[0]}`);
  else if (pendientes.length) aviso("Pedido y fotos guardados.");
  location.hash = "#/pedido/" + nuevoId;
}

/* ---------- 6.5 Detalle del pedido ---------- */
function mensajesWa(p) {
  const nombre = cli(p.cliente_id).nombre.split(" ")[0];
  const prod = producto(p);
  const cuando = `${fLarga(p.fecha_entrega).toLowerCase().replace(/ de \d{4}$/, "")} a las ${hora(p.fecha_entrega)}`;
  const d = diasHasta(p.fecha_entrega);
  const falta = redondo(Math.max(0, p.precio * 0.5 - pagado(p)));
  return [
    ["Confirmación", `Hola ${nombre}, ¡tu pedido está confirmado! ${prod} para el ${cuando}.` + (pagado(p) ? ` Gracias por tu adelanto de ${soles(pagado(p))}.` : "")],
    ["Recordatorio", `Hola ${nombre}, te recuerdo que tu pedido (${prod.toLowerCase()}) se entrega ${d === 0 ? "hoy, " : d === 1 ? "mañana, " : "el "}${cuando}. ` + (saldo(p) ? `Saldo pendiente: ${soles(saldo(p))}.` : "Tu pedido ya está pagado por completo.")],
    ["Solicitud de adelanto", `Hola ${nombre}, para dejar listo tu pedido de ${prod.toLowerCase()} (entrega: ${cuando}) necesito el adelanto del 50 %: ${soles(falta)}. ¡Gracias!`]
  ];
}

/* mensaje precargado para los botones de las listas */
function textoWa(p) {
  const nombre = cli(p.cliente_id).nombre.split(" ")[0];
  if (p.estado === "Confirmado") return mensajesWa(p)[0][1];
  if (p.estado === "En seguimiento") return mensajesWa(p)[2][1];
  return `Hola ${nombre}, te escribo por tu pedido (${producto(p).toLowerCase()}) del ${fLarga(p.fecha_entrega).toLowerCase()} a las ${hora(p.fecha_entrega)}.`;
}
/* en la ficha del cliente: su próximo pedido pendiente o, si no hay, el último */
function textoWaCliente(c) {
  const suyos = BD.pedidos.filter(p => p.cliente_id === c.id);
  const p = suyos.filter(activo).sort(porEntrega)[0] || suyos.sort((a, b) => b.id - a.id)[0];
  return p ? textoWa(p) : `Hola ${c.nombre.split(" ")[0]}, te escribo por tu pedido.`;
}

function pantallaDetalle(id) {
  const p = BD.pedidos.find(x => x.id === id);
  if (!p) return marco("pedidos", volver + "<p>Ese pedido no existe.</p>");
  const c = cli(p.cliente_id);
  const dato = (t, val, clase = "") => val ? `<div class="${clase}"><dt>${t}</dt><dd>${esc(val)}</dd></div>` : "";
  const faltaAdelanto = pagado(p) < p.precio * 0.5;
  const puedePagar = !anulado(p) && saldo(p) > 0;
  /* solicitud de adelanto solo tiene sentido si aún falta el 50 % */
  const textos = mensajesWa(p).filter((_, i) => i !== 2 || (faltaAdelanto && activo(p)))
    .filter(([n]) => !(n === "Confirmación" && p.estado !== "Confirmado"));
  const elegido = textos.find(t => t[0] === ui.plantilla) || textos[0];
  const url = enlaceWa(c.telefono, elegido[1]);
  const pagos = [...p.pagos].sort((a, b) => a.creado_en.localeCompare(b.creado_en));
  const historial = [...p.historial].sort((a, b) => a.creado_en.localeCompare(b.creado_en)).reverse();
  const cuando = t => { const d = new Date(t); const local = `${iso(d)}T${dos(d.getHours())}:${dos(d.getMinutes())}`; return `${fMedia(local)} ${d.getFullYear()} · ${hora(local)}`; };

  return marco("pedidos", `
    <header class="fila entre abajo">
      <div class="col">${volver}<div class="fila"><h1>Pedido ${codigo(p.id)}</h1>${pastilla(p.estado)}</div><p class="gris">${esc(c.nombre)} · ${esc(producto(p))}</p></div>
      <div class="fila">
        ${activo(p) ? `<a class="btn" href="#/editar/${p.id}">${ico("lapiz")}Editar</a>
        <button class="btn borde" data-a="panel" data-v="cancelar">${ico("equis")}Cancelar pedido</button>` : ""}
        ${p.estado === "Confirmado" ? `<button class="btn primario" data-a="entregar" data-id="${p.id}">${ico("caja")}Marcar como entregado</button>` : ""}
      </div>
    </header>
    ${ui.panel === "cancelar" && activo(p) ? `<form class="caja aviso-plazo" id="f-cancelar" data-id="${p.id}">
      <h3>¿Cancelar este pedido?</h3><p>El pedido pasará a «Cancelado» y se conservará en el historial. No podrás editarlo ni reabrirlo.</p>
      <div class="col ancho-medio"><label for="motivo">Motivo (opcional)</label><textarea id="motivo" placeholder="Ej.: la clienta cambió la fecha del evento"></textarea></div>
      <div class="fila"><button type="button" class="btn" data-a="panel" data-v="">Volver</button><button class="btn peligro">Sí, cancelar pedido</button></div></form>` : ""}
    <div class="detalle">
      <div class="izq">
        <section class="caja"><h2>Datos del pedido</h2><dl>
          ${dato("Cliente", c.nombre)}${dato("Teléfono", c.telefono)}
          ${dato("Entrega", `${fLarga(p.fecha_entrega)}, ${hora(p.fecha_entrega)}`)}${dato("Precio cotizado", soles(p.precio))}
          ${dato("Fecha límite del adelanto", p.estado === "En seguimiento" ? fLarga(p.plazo_adelanto) : "")}
          ${dato("Tipo de producto", p.tipo)}${dato("Sabor", p.sabor)}${dato("Tamaño", p.tamano)}${dato("Relleno", p.relleno)}
          ${dato("Descripción del diseño", p.diseno, "ancho")}${dato("Dedicatoria", p.dedicatoria, "ancho")}${dato("Alergias o notas", p.notas, "ancho")}
        </dl></section>
        ${seccionFotos(p)}
      </div>
      <div class="der">
        <section class="caja"><h2>Adelanto y saldo</h2>
          <div class="fila g10">
            <div class="monto"><small>Precio</small>${soles(p.precio)}</div>
            <div class="monto"><small>Adelanto (50 %)</small>${soles(p.precio / 2)}</div>
            <div class="monto"><small>Pagado</small>${soles(pagado(p))}</div>
            <div class="monto destacado"><small>Saldo pendiente</small>${anulado(p) ? "—" : soles(saldo(p))}</div>
          </div>
          <b class="chico">Pagos registrados</b>
          ${pagos.map(x => `<div class="pago"><span>${x.tipo === "saldo" ? "Saldo" : "Adelanto"} · ${fMedia(x.fecha)} · ${x.medio}</span><b>${soles(x.monto)}</b></div>`).join("") || '<p class="chico gris">Todavía no hay pagos.</p>'}
          ${puedePagar ? `<button class="btn primario" data-a="panel" data-v="pagar">${ico("cartera")}${faltaAdelanto ? "Registrar adelanto" : "Registrar pago del saldo"}</button>` : ""}
          ${!anulado(p) && saldo(p) === 0 ? `<div class="pastilla exito">${ico("check")}Saldo pagado por completo</div>` : ""}
          ${ui.panel === "pagar" && puedePagar ? `<form class="panel" id="f-pago" data-id="${p.id}" novalidate>
            <div class="col"><label for="monto">Monto (S/)</label><input id="monto" inputmode="decimal" value="${(faltaAdelanto ? p.precio / 2 - pagado(p) : saldo(p)).toFixed(2)}">
              <span class="chico gris">Debe ser mayor que 0 y no superar el saldo pendiente (${soles(saldo(p))}).</span></div>
            <div class="fila">
              <div class="col crece"><label for="medio">Medio de pago</label><select id="medio"><option>Efectivo</option><option>Yape</option><option>Plin</option><option>Transferencia</option></select></div>
              <div class="col crece"><label for="fpago">Fecha</label><input id="fpago" type="date" value="${hoy()}"></div>
            </div>
            <div class="fila"><button class="btn primario">Guardar pago</button><button type="button" class="btn" data-a="panel" data-v="">Cancelar</button></div>
          </form>` : ""}
        </section>
        <section class="caja"><h2>Compartir y recordar</h2>
          <button class="btn" data-a="panel" data-v="wa">${ico("chat")}Escribir por WhatsApp</button>
          ${ui.panel === "wa" ? `<div class="panel"><b>Elige un mensaje</b>
            <div class="fila g8">${textos.map(t => `<button class="btn chip ${t === elegido ? "on" : ""}" data-a="plantilla" data-v="${t[0]}">${t[0]}</button>`).join("")}</div>
            <div class="caja mensaje-wa">${esc(elegido[1])}</div>
            ${url ? `<a class="btn primario" href="${url}" target="_blank" rel="noopener">Abrir WhatsApp</a>` : '<button class="btn primario" disabled>Teléfono no válido</button>'}
            <span class="chico gris">Se abrirá el chat con este texto ya escrito. Tú lo revisas y lo envías.</span></div>` : ""}
          <button class="btn" data-a="pdf" data-id="${p.id}">${ico("bajar")}Descargar resumen (PDF)</button>
          <button class="btn" data-a="ics" data-id="${p.id}">${ico("calendario")}Agregar al calendario del celular</button>
        </section>
        <section class="caja"><h2>Historial de estados</h2>
          ${historial.map(h => `<div class="fila sin-salto arriba">
            <span class="punto grande ${ESTADOS[h.estado_nuevo][0]}"></span>
            <div><b>${h.estado_anterior || "Pedido creado"} → ${h.estado_nuevo}</b><div class="chico gris">${cuando(h.creado_en)}${h.nota ? " · " + esc(h.nota) : ""}</div></div></div>`).join("")}
        </section>
      </div>
    </div>`);
}

/* "PDF": se arma una hoja sencilla y se usa Imprimir > Guardar como PDF */
function imprimirResumen(p) {
  const c = cli(p.cliente_id);
  const filas = [["Cliente", c.nombre], ["Teléfono", c.telefono], ["Entrega", `${fLarga(p.fecha_entrega)}, ${hora(p.fecha_entrega)}`],
    ["Pedido", producto(p)], ["Relleno", p.relleno], ["Diseño", p.diseno], ["Dedicatoria", p.dedicatoria], ["Alergias o notas", p.notas],
    ["Estado", p.estado], ["Precio", soles(p.precio)], ["Pagado", soles(pagado(p))], ["Saldo", anulado(p) ? "—" : soles(saldo(p))]];
  document.getElementById("impresion").innerHTML = `<h1>PedidoDulce</h1><h2>Pedido ${codigo(p.id)}</h2>` +
    filas.filter(f => f[1]).map(([t, v]) => `<p><b>${t}:</b> ${esc(v)}</p>`).join("");
  window.print();
}
/* archivo .ics: el celular lo abre y agrega la entrega a su calendario */
function descargarEvento(p) {
  const limpio = t => String(t).replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
  const inicio = p.fecha_entrega.slice(0, 16).replace(/[-:]/g, "") + "00";
  const texto = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PedidoDulce//ES", "BEGIN:VEVENT",
    `UID:${codigo(p.id)}@pedidodulce`, "DTSTAMP:" + new Date().toISOString().replace(/[-:]|\.\d{3}/g, ""),
    "DTSTART:" + inicio, "DURATION:PT1H", "SUMMARY:" + limpio(`Entregar ${codigo(p.id)} · ${cli(p.cliente_id).nombre}`),
    "DESCRIPTION:" + limpio(producto(p)),
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:" + limpio(`Mañana se entrega ${codigo(p.id)}`), "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([texto], { type: "text/calendar" }));
  a.download = codigo(p.id) + ".ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- 6.6 Clientes ---------- */
function pantallaClientes() {
  const f = ui.form;   /* null = cerrado, {} = nuevo, {id,...} = editando */
  const campo = (id, texto, tipo, valor, ph) => `<div class="col crece"><label for="${id}">${texto}</label>${id === "buscar" ? `<div class="lupa">${ico("buscar")}<input id="${id}" type="${tipo}" value="${esc(valor)}" placeholder="${ph}"></div>` : `<input id="${id}" type="${tipo}" value="${esc(valor)}" placeholder="${ph}">`}</div>`;
  return marco("clientes", `
    ${cabecera("Clientes", "Su nombre y teléfono se reutilizan en cada pedido.")}
    <section class="caja"><div class="fila abajo">
      ${campo("buscar", "Buscar por nombre o teléfono", "search", ui.buscarCli, "Ej.: Lucía o 900")}
      <button class="btn primario" data-a="nuevo-cliente">${ico("mas")}Nuevo cliente</button>
    </div></section>
    ${f ? `<form class="caja" id="f-cliente" novalidate><h2>${f.id ? "Editar cliente" : "Nuevo cliente"}</h2>
      <div class="fila arriba">${campo("nombre", "Nombre *", "text", f.nombre, "Nombre y apellido")}${campo("telefono", "Teléfono *", "tel", f.telefono, "Ej.: 987 654 321")}</div>
      ${campo("nota", "Nota (opcional)", "text", f.nota, "Ej.: prefiere que le escriban por la tarde")}
      <div id="err-cliente" class="error oculto" role="alert"></div>
      <div class="fila"><button class="btn primario">Guardar cliente</button><button type="button" class="btn" data-a="cerrar-cliente">Cancelar</button></div></form>` : ""}
    <section class="caja" id="resultados">${listaClientes()}</section>`);
}
function listaClientes() {
  const q = sinTildes(ui.buscarCli).trim();
  const qNum = q.replace(/\s/g, "");
  const lista = BD.clientes
    .filter(c => !q || sinTildes(c.nombre).includes(q) || (/^\+?\d+$/.test(qNum) && c.telefono.replace(/\s/g, "").includes(qNum)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  return `<div class="tabla t-cli">
    <div class="tr th"><div>Cliente</div><div>Teléfono</div><div>Último pedido</div><div></div></div>
    ${lista.map(c => {
      const ultimo = Math.max(0, ...BD.pedidos.filter(p => p.cliente_id === c.id).map(p => p.id));
      return `<div class="tr">
        <div class="col"><span class="nombre">${esc(c.nombre)}</span><span class="chico gris">${esc(c.nota) || "Sin nota"}</span></div>
        <div>${esc(c.telefono)}</div>
        <div>${ultimo ? `<a class="negrita" href="#/pedido/${ultimo}">${codigo(ultimo)}</a>` : "—"}</div>
        <div class="fila g8 sin-salto">${botonWa(c, textoWaCliente(c))}<button class="btn borde icono" data-a="editar-cliente" data-id="${c.id}" aria-label="Editar a ${esc(c.nombre)}">${ico("lapiz")}</button></div>
      </div>`;
    }).join("")}
  </div>
  <p class="chico gris">${lista.length} ${lista.length === 1 ? "cliente" : "clientes"}</p>`;
}
