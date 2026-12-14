"use strict";

/* =====================================================================
   DATOS
   Las dos versiones (Supabase y prueba) tienen las mismas funciones, así
   las pantallas no necesitan saber cuál se está usando.
   ===================================================================== */
function datosSupabase() {
  let sb;
  const revisar = r => { if (r.error) throw new Error(r.error.message); return r.data; };
  return {
    async iniciar() {
      await new Promise((ok, falla) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js";
        s.onload = ok;
        s.onerror = () => falla(new Error("No se pudo cargar Supabase. Revisa tu conexión a internet."));
        document.head.appendChild(s);
      });
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    },
    async haySesion() { return !!(await sb.auth.getSession()).data.session; },
    async entrar(email, password) { return !(await sb.auth.signInWithPassword({ email, password })).error; },
    async salir() { await sb.auth.signOut(); },
    async cargar() {
      const clientes = revisar(await sb.from("clientes").select("*"));
      const pedidos = revisar(await sb.from("pedidos").select("*, pagos(*), historial:historial_estados(*)"));
      return { clientes, pedidos };
    },
    async guardarCliente({ id, ...c }) {
      const q = id ? sb.from("clientes").update(c).eq("id", id) : sb.from("clientes").insert(c);
      return revisar(await q.select().single()).id;
    },
    async guardarPedido({ id, ...p }) {
      const q = id ? sb.from("pedidos").update(p).eq("id", id) : sb.from("pedidos").insert(p);
      return revisar(await q.select().single()).id;
    },
    async registrarPago(pago) { revisar(await sb.from("pagos").insert(pago)); },
    /* fotos: el archivo va a Storage y su ruta a la tabla fotos_pedido */
    async fotos(pedido_id) {
      const filas = revisar(await sb.from("fotos_pedido").select("id, ruta").eq("pedido_id", pedido_id).order("id"));
      if (!filas.length) return [];
      const urls = revisar(await sb.storage.from("fotos").createSignedUrls(filas.map(f => f.ruta), 3600));
      return filas.map((f, i) => ({ id: f.id, url: urls[i].signedUrl }));
    },
    async subirFoto(pedido_id, archivo) {
      const ruta = `${pedido_id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${archivo.type === "image/png" ? "png" : "jpg"}`;
      revisar(await sb.storage.from("fotos").upload(ruta, archivo, { contentType: archivo.type }));
      const r = await sb.from("fotos_pedido").insert({ pedido_id, ruta });
      if (r.error) { await sb.storage.from("fotos").remove([ruta]); throw new Error(r.error.message); }
    },
    async borrarFoto(id) {
      const fila = revisar(await sb.from("fotos_pedido").delete().eq("id", id).select("ruta").single());
      revisar(await sb.storage.from("fotos").remove([fila.ruta]));
    }
  };
}

function datosPrueba() {
  const CLAVE = "pedidodulce_prueba";
  let bd = null, sesion = false;
  const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } };
  const grabar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(bd)); } catch {} };
  const nuevoId = lista => Math.max(0, ...lista.map(x => x.id)) + 1;
  const anotar = (p, anterior, nota = "", cuando = new Date().toISOString()) =>
    p.historial.push({ estado_anterior: anterior, estado_nuevo: p.estado, nota, creado_en: cuando });
  /* mismas reglas que los "triggers" del archivo SQL */
  function confirmarSiToca(p) {
    if (p.estado === "En seguimiento" && pagado(p) >= p.precio * 0.5) {
      p.estado = "Confirmado";
      anotar(p, "En seguimiento", "Llegó el adelanto del 50 %");
    }
  }
  /* en modo de prueba las fotos se guardan en IndexedDB (aguanta archivos grandes) */
  let almacen = null, urls = [];
  const abrirAlmacen = () => new Promise(ok => {
    try {
      const r = indexedDB.open("pedidodulce_fotos", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("fotos", { keyPath: "id", autoIncrement: true }).createIndex("pedido", "pedido_id");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch { ok(null); }
  });
  async function enAlmacen(modo, accion) {
    almacen = almacen || await abrirAlmacen();
    if (!almacen) throw new Error("Este navegador no permite guardar fotos en modo de prueba.");
    return new Promise((ok, falla) => {
      const t = almacen.transaction("fotos", modo), r = accion(t.objectStore("fotos"));
      t.oncomplete = () => ok(r.result);
      t.onabort = () => falla(new Error("No se pudo guardar la foto. Puede que no quede espacio."));
    });
  }
  const fotosDe = id => enAlmacen("readonly", a => a.index("pedido").getAll(id));
  function exigirEditable(pedido_id) {
    const p = bd.pedidos.find(x => x.id === pedido_id);
    if (!activo(p)) throw new Error(`Un pedido ${p.estado.toLowerCase()} ya no se puede modificar`);
  }
  return {
    async fotos(pedido_id) {
      const filas = await fotosDe(pedido_id);
      urls.forEach(u => URL.revokeObjectURL(u));
      urls = filas.map(f => URL.createObjectURL(f.archivo));
      return filas.map((f, i) => ({ id: f.id, url: urls[i] }));
    },
    async subirFoto(pedido_id, archivo) {
      exigirEditable(pedido_id);
      if ((await fotosDe(pedido_id)).length >= MAX_FOTOS) throw new Error("Cada pedido admite hasta 5 fotos");
      await enAlmacen("readwrite", a => a.add({ pedido_id, archivo }));
    },
    async borrarFoto(id) {
      exigirEditable((await enAlmacen("readonly", a => a.get(id))).pedido_id);
      await enAlmacen("readwrite", a => a.delete(id));
    },
    async iniciar() {
      bd = leer() || ejemplos(); grabar();
      try { sesion = sessionStorage.getItem(CLAVE) === "1"; } catch {}
    },
    async haySesion() { return sesion; },
    async entrar(correo, clave) {
      if (!correo || !clave) return false;
      sesion = true; try { sessionStorage.setItem(CLAVE, "1"); } catch {}
      return true;
    },
    async salir() { sesion = false; try { sessionStorage.removeItem(CLAVE); } catch {} },
    async cargar() { return structuredClone(bd); },
    async guardarCliente(c) {
      if (c.id) Object.assign(bd.clientes.find(x => x.id === c.id), c);
      else bd.clientes.push(c = { ...c, id: nuevoId(bd.clientes) });
      grabar(); return c.id;
    },
    async guardarPedido(datos) {
      let p;
      if (datos.id) {
        p = bd.pedidos.find(x => x.id === datos.id);
        const antes = p.estado;
        if (!activo(p)) throw new Error(`Un pedido ${antes.toLowerCase()} ya no se puede modificar`);
        if (datos.precio !== undefined && datos.precio < pagado(p)) throw new Error("El precio no puede ser menor que lo ya pagado");
        Object.assign(p, datos);
        if (p.estado !== antes) anotar(p, antes, p.estado === "Cancelado" ? p.motivo_cancelacion : "");
        else confirmarSiToca(p);
      } else {
        p = { motivo_cancelacion: "", ...datos, id: nuevoId(bd.pedidos), estado: "En seguimiento", pagos: [], historial: [] };
        anotar(p, null); bd.pedidos.push(p);
      }
      grabar(); return p.id;
    },
    async registrarPago(pago) {
      const p = bd.pedidos.find(x => x.id === pago.pedido_id);
      if (anulado(p)) throw new Error("No se registran pagos en un pedido " + p.estado.toLowerCase());
      if (pago.monto > saldo(p)) throw new Error("El pago supera el saldo pendiente");
      p.pagos.push({ ...pago, tipo: pagado(p) < p.precio * 0.5 ? "adelanto" : "saldo", creado_en: new Date().toISOString() });
      confirmarSiToca(p); grabar();
    }
  };

  /* los datos del prototipo, con las fechas movidas para que "hoy" sea hoy */
  function ejemplos() {
    const nombres = ["Andrea Paredes","Carlos Mendoza","Diego Salas","Gabriela León","Jimena Flores","Lucía Ramos","Marcela Ríos","Pablo Huamán","Rosa Cáceres","Sofía Villanueva","Valeria Torres"];
    const clientes = nombres.map((nombre, i) => ({ id: i + 1, nombre, telefono: telefonoValido("900000" + (101 + i)), nota: i === 5 ? "Sin frutos secos" : "" }));
    /* id, cliente, días, hora, tipo, sabor, tamaño, precio, pagos, plazo, estado, medio */
    const filas = [
      [28,10,-6,"16:00","Torta","cumpleaños","",200,[100,100],-10,"Entregado"],
      [30,4,-5,"15:00","Torta","moka","",140,[],-8,"Perdido"],
      [31,8,-4,"09:00","Cupcakes","","x 24",192,[96,96],-7,"Entregado"],
      [33,7,-3,"14:00","Torta","fresas","",160,[],-4,"Cancelado"],
      [36,5,3,"15:00","Torta","zanahoria","",130,[],-1,"En seguimiento"],
      [38,6,0,"18:00","Torta","chocolate","20 cm",180,[90],-4,"Confirmado"],
      [40,1,1,"10:00","Cupcakes","","x 12",96,[48],-2,"Confirmado"],
      [41,2,2,"13:00","Torta","tres leches","",150,[],1,"En seguimiento"],
      [43,9,5,"16:00","Torta","vainilla","temática unicornio",220,[110],-1,"Confirmado"],
      [44,3,7,"11:00","Alfajores","","x 24",84,[],3,"En seguimiento"],
      [45,11,8,"17:00","Torta","red velvet","",170,[85],1,"Confirmado"]
    ];
    const pedidos = filas.map(([id, cliente_id, d, h, tipo, sabor, tamano, precio, montos, plazo, estado]) => {
      const creado = sumarDias(hoy(), Math.min(d, 0) - 7) + "T10:30:00";
      const p = { id, cliente_id, fecha_entrega: sumarDias(hoy(), d) + "T" + h, precio, plazo_adelanto: sumarDias(hoy(), plazo),
        tipo, sabor, tamano, relleno: "", diseno: "", dedicatoria: "", notas: "", estado: "En seguimiento",
        motivo_cancelacion: estado === "Cancelado" ? "cambió la fecha del evento" : "", pagos: [], historial: [] };
      anotar(p, null, "", creado);
      p.pagos = montos.map((monto, i) => ({ monto, medio: i ? "Efectivo" : "Yape", tipo: i ? "saldo" : "adelanto", fecha: sumarDias(hoy(), Math.min(d, 0) - (i ? 0 : 5)), creado_en: creado }));
      if (montos.length) { p.estado = "Confirmado"; anotar(p, "En seguimiento", "Llegó el adelanto del 50 %", creado); }
      if (estado !== p.estado) { const antes = p.estado; p.estado = estado; anotar(p, antes, p.motivo_cancelacion, creado); }
      if (id === 38) Object.assign(p, { relleno: "Manjar blanco", diseno: "Flores pastel de crema sobre fondo rosa.", dedicatoria: "Feliz cumpleaños, mamá", notas: "Sin frutos secos." });
      return p;
    });
    return { clientes, pedidos };
  }
}

const datos = MODO_PRUEBA ? datosPrueba() : datosSupabase();
