"use strict";

/* =====================================================================
   NAVEGACIÓN Y EVENTOS
   La parte después de # decide qué pantalla se muestra.
   ===================================================================== */
const app = document.getElementById("app");
let rutaAnterior = "";
let turno = 0;

function aviso(texto) {
  const m = document.getElementById("mensaje");
  m.textContent = texto; m.classList.remove("oculto");
  clearTimeout(aviso.reloj);
  aviso.reloj = setTimeout(() => m.classList.add("oculto"), Math.max(4000, texto.length * 70));
}

async function mostrar() {
  const miTurno = ++turno;
  const [, ruta = "dashboard", id] = location.hash.split("/");
  if (!(await datos.haySesion())) { app.innerHTML = pantallaLogin(); rutaAnterior = ""; return; }
  if (location.hash !== rutaAnterior) {
    if (ui.panel !== "ir-a-pagar") ui.panel = ""; else ui.panel = "pagar";
    ui.plantilla = null;
    fotos = null;
    if (ruta !== "clientes") ui.form = null;
    if (!["nuevo", "editar", "clientes"].includes(ruta)) borrador = null;
    if (!borrador) ui.nuevas = [];
    window.scrollTo(0, 0);
  }
  rutaAnterior = location.hash;
  const nuevos = await datos.cargar();
  if (miTurno !== turno) return;   /* ya se pidió otra pantalla */
  BD = nuevos;
  if ((ruta === "pedido" || ruta === "editar") && (!fotos || fotos.id !== Number(id))) {
    let traidas;
    try { traidas = { id: Number(id), lista: await datos.fotos(Number(id)) }; }
    catch (e) { traidas = { id: Number(id), lista: [], error: e.message }; }
    if (miTurno !== turno) return;
    fotos = traidas;
  }
  app.innerHTML =
    ruta === "pedidos" ? pantallaPedidos() :
    ruta === "nuevo" ? pantallaFormulario(null) :
    ruta === "editar" ? pantallaFormulario(Number(id)) :
    ruta === "pedido" ? pantallaDetalle(Number(id)) :
    ruta === "clientes" ? pantallaClientes() : pantallaDashboard();
  calcularPrecio();
}

/* ejecuta una acción y, si algo falla, muestra el motivo */
let ocupado = false;
async function hacer(accion) {
  if (ocupado) return;
  ocupado = true;
  try { await accion(); }
  catch (e) { aviso(e.message || "Algo salió mal. Inténtalo de nuevo."); }
  finally { ocupado = false; }
}

app.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const { a, v } = b.dataset, id = Number(b.dataset.id);
  if (a === "crear-cliente") {          /* se guarda lo escrito para no perderlo */
    const form = document.getElementById("f-pedido");
    borrador = { ...Object.fromEntries(new FormData(form)), id: Number(form.dataset.id) || null };
    ui.form = {};
    return;
  }
  if (a === "ver-foto") {
    const visor = document.getElementById("visor");
    visor.querySelector("img").src = b.dataset.url;
    visor.showModal();
    return;
  }
  if (a === "quitar-nueva") {
    ui.nuevas.splice(id, 1);
    document.getElementById("fotos-form").innerHTML = fotosFormulario(Number(document.getElementById("f-pedido").dataset.id) || null);
    return;
  }
  hacer(async () => {
    if (a === "salir") { await datos.salir(); location.hash = "#/login"; return mostrar(); }
    if (a === "vista") ui.vista = v;
    if (a === "dia") ui.dia = v;
    if (a === "estado") ui.estado = v;
    if (a === "limpiar") Object.assign(ui, { q: "", desde: "", hasta: "", estado: "Todos" });
    if (a === "panel") ui.panel = ui.panel === v ? "" : v;
    if (a === "plantilla") ui.plantilla = v;
    if (a === "abrir-plazo") ui.panel = "plazo" + id;
    if (a === "adelanto") { ui.panel = "ir-a-pagar"; location.hash = "#/pedido/" + id; return; }
    if (a === "nuevo-cliente") ui.form = {};
    if (a === "cerrar-cliente") { ui.form = null; if (borrador) { location.hash = borrador.id ? "#/editar/" + borrador.id : "#/nuevo"; return; } }
    if (a === "editar-cliente") { ui.form = { ...cli(id) }; window.scrollTo(0, 0); }
    if (a === "pdf") return imprimirResumen(BD.pedidos.find(p => p.id === id));
    if (a === "ics") return descargarEvento(BD.pedidos.find(p => p.id === id));
    if (a === "perdido") {
      if (!confirm("¿Marcar este pedido como perdido? No se podrá reabrir.")) return;
      await datos.guardarPedido({ id, estado: "Perdido" });
    }
    if (a === "entregar") {
      const p = BD.pedidos.find(x => x.id === id);
      if (!confirm(saldo(p) ? `Queda un saldo de ${soles(saldo(p))} por cobrar. ¿Marcar como entregado igualmente?` : "¿Marcar como entregado?")) return;
      await datos.guardarPedido({ id, estado: "Entregado" });
    }
    if (a === "borrar-foto") {
      if (!confirm("¿Eliminar esta foto?")) return;
      await datos.borrarFoto(id);
      fotos = null;
    }
    await mostrar();
  });
});

/* al elegir archivos: en el formulario esperan a «Guardar»; en el detalle se suben ya */
app.addEventListener("change", e => {
  const input = e.target;
  if (!input.matches("[data-foto]")) return;
  const archivos = [...input.files];
  input.value = "";
  hacer(async () => {
    const form = input.closest("#f-pedido");
    const id = form ? Number(form.dataset.id) || null : fotos.id;
    const ocupadas = (id ? fotos.lista.length : 0) + (form ? ui.nuevas.length : 0);
    const { buenas, errores } = await revisarFotos(archivos, MAX_FOTOS - ocupadas);
    if (form) {
      ui.nuevas.push(...buenas.map(archivo => ({ archivo, url: URL.createObjectURL(archivo) })));
      document.getElementById("fotos-form").innerHTML = fotosFormulario(id);
    } else if (buenas.length) {
      aviso("Subiendo fotos…");
      try { for (const archivo of buenas) await datos.subirFoto(id, archivo); }
      finally { fotos = null; await mostrar(); }
      aviso("Fotos guardadas.");
    }
    if (errores.length) aviso(errores.join("\n"));
  });
});

app.addEventListener("submit", e => {
  e.preventDefault();
  const form = e.target, id = Number(form.dataset.id);
  const val = n => document.getElementById(n).value.trim();
  hacer(async () => {
    if (form.id === "f-login") {
      if (await datos.entrar(val("correo"), val("clave"))) {
        location.hash = "#/dashboard";
        await mostrar();
      } else document.getElementById("err-login").classList.remove("oculto");
      return;
    }
    if (form.id === "f-pedido") return guardarFormulario(form);
    if (form.id === "f-plazo") {
      await datos.guardarPedido({ id, plazo_adelanto: val("nuevo-plazo") });
      ui.panel = ""; aviso("Plazo ampliado.");
    }
    if (form.id === "f-cancelar") {
      await datos.guardarPedido({ id, estado: "Cancelado", motivo_cancelacion: val("motivo") });
      ui.panel = "";
    }
    if (form.id === "f-pago") {
      const monto = redondo(Number(val("monto").replace(",", ".")));
      const p = BD.pedidos.find(x => x.id === id);
      if (!(monto > 0) || monto > saldo(p)) return aviso(`El monto debe ser mayor que 0 y no superar ${soles(saldo(p))}.`);
      if (!val("fpago")) return aviso("Indica la fecha del pago.");
      await datos.registrarPago({ pedido_id: id, monto, medio: val("medio"), fecha: val("fpago") });
      ui.panel = ""; aviso("Pago registrado.");
    }
    if (form.id === "f-cliente") {
      const telefono = telefonoValido(val("telefono"));
      const error = !val("nombre") ? "Escribe el nombre del cliente." : !telefono ? "Escribe un teléfono válido, por ejemplo 987 654 321." : "";
      if (error) {
        const caja = document.getElementById("err-cliente");
        caja.textContent = error; caja.classList.remove("oculto");
        return;
      }
      const c = { nombre: val("nombre"), telefono, nota: val("nota") };
      if (ui.form.id) c.id = ui.form.id;
      const nuevo = await datos.guardarCliente(c);
      ui.form = null; aviso("Cliente guardado.");
      if (borrador) {                     /* volver al pedido que se estaba llenando */
        borrador.cliente_id = nuevo;
        location.hash = borrador.id ? "#/editar/" + borrador.id : "#/nuevo";
        return;
      }
    }
    await mostrar();
  });
});

/* buscadores y cálculo en vivo: solo se redibuja la lista, no toda la pantalla */
app.addEventListener("input", e => {
  const { id, value } = e.target;
  if (id === "q" || id === "desde" || id === "hasta") { ui[id] = value; document.getElementById("resultados").innerHTML = resultados(); }
  if (id === "buscar") { ui.buscarCli = value; document.getElementById("resultados").innerHTML = listaClientes(); }
  if (id === "precio") calcularPrecio();
  if (id === "plazo_adelanto") e.target.dataset.tocado = "1";
  if (id === "fecha") {                    /* el plazo sugerido no pasa de la entrega */
    const plazo = document.getElementById("plazo_adelanto");
    if (!document.getElementById("f-pedido").dataset.id && !plazo.dataset.tocado && value >= hoy())
      plazo.value = [sumarDias(hoy(), 3), value].sort()[0];
  }
});

window.addEventListener("hashchange", () => mostrar().catch(e => aviso(e.message)));
datos.iniciar().then(mostrar).catch(e => { app.innerHTML = `<p class="caja">${esc(e.message)}</p>`; });

/* permite instalar la app en el celular (solo funciona publicada en internet) */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js");
