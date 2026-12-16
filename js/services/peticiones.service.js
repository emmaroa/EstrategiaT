/**
 * Servicio CRUD — Peticiones a Almacén
 */
(function (global) {
  function getClient() {
    return global.supabaseClient || null;
  }

  const TAMANO_BLOQUE = 1000;
  const GDAVIS_ID = '827cb6d4-5879-4a85-9fdf-b325f37250e6';
  let propias = new Set();
  function usuarioActual() { try { return JSON.parse(localStorage.getItem('usuarioActivo') || 'null'); } catch (_) { return null; } }
  function edicionSoloPropias(usuario = usuarioActual()) {
    return usuario?.id === GDAVIS_ID;
  }
  function puedeEditarPropia(peticion) {
    const usuario = usuarioActual();
    return edicionSoloPropias(usuario) && usuario.activo !== false && Boolean(peticion?.id && propias.has(peticion.id));
  }
  async function consultarPropias(id) {
    const usuario = usuarioActual();
    if (!edicionSoloPropias(usuario) || usuario.activo === false) return {data:[],error:null};
    const ids = new Set();
    for(let offset=0;;offset+=TAMANO_BLOQUE) {
      let query=getClient().from('auditoria').select('entidad_id').eq('usuario_id',usuario.id).eq('entidad_tipo','peticiones')
        .or('metadata->>operacion.eq.INSERT,accion.eq.Creo nueva peticion').order('id',{ascending:true});
      if(id)query=query.eq('entidad_id',id);
      const response=await query.range(offset,offset+TAMANO_BLOQUE-1);
      if(response.error)return {data:[],error:response.error};
      (response.data||[]).forEach(row=>{if(row.entidad_id)ids.add(row.entidad_id);});
      if((response.data||[]).length<TAMANO_BLOQUE)break;
    }
    return {data:Array.from(ids),error:null};
  }
  async function cargarPropias() {
    propias=new Set();
    const response=await consultarPropias();
    if(!response.error)propias=new Set(response.data);
    return response;
  }

  async function listarEnBloques(configurarConsulta) {
    const client = getClient();
    if (!client) return { data: [], count: 0, error: { message: "Sin conexión" } };

    const registros = [];
    let total = null;
    let desde = 0;

    while (total == null || registros.length < total) {
      let consulta = client
        .from("peticiones")
        .select("*", { count: desde === 0 ? "exact" : undefined })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });

      if (typeof configurarConsulta === "function") {
        consulta = configurarConsulta(consulta);
      }

      const resultado = await consulta.range(desde, desde + TAMANO_BLOQUE - 1);
      if (resultado.error) {
        return { data: registros, count: total || registros.length, error: resultado.error };
      }

      const bloque = resultado.data || [];
      registros.push.apply(registros, bloque);
      if (desde === 0 && typeof resultado.count === "number") total = resultado.count;
      if (bloque.length < TAMANO_BLOQUE) break;
      desde += TAMANO_BLOQUE;
    }

    return {
      data: registros,
      count: typeof total === "number" ? total : registros.length,
      error: null
    };
  }

  async function listar() {
    let usuario = null;
    try {
      usuario = JSON.parse(localStorage.getItem("usuarioActivo") || "null");
    } catch (_) {}
    const rol = String(usuario && (usuario.rol || usuario.rol_original) || "")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, "");
    return listarEnBloques(function (consulta) {
      let filtrada = consulta.or("origen_peticion.is.null,origen_peticion.eq.normal,estado_autorizacion.eq.autorizada");
      if (rol === "coordinadorinfraestructura" && Number(usuario?.permisos_version)!==2) {
        filtrada = filtrada.ilike("dependencia", "%Infraestructura%");
      }
      return filtrada;
    });
  }

  async function listarPeticionesCoordinadores() {
    return listarEnBloques(function (consulta) {
      return consulta.eq("origen_peticion", "coordinador");
    });
  }

  async function listarPorAreas(areas) {
    const client = getClient();
    if (!client) return { data: [], count: 0, error: { message: "Sin conexiÃ³n" } };

    const areasValidas = Array.isArray(areas)
      ? areas.map(function (area) { return String(area || "").trim(); }).filter(Boolean)
      : [];

    if (!areasValidas.length) {
      return { data: [], count: 0, error: null };
    }

    return listarEnBloques(function (consulta) {
      return consulta.in("area", areasValidas);
    });
  }

  function normalizarUnidadValidacion(valor) {
    return String(valor || "").trim().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function esUnidadStock(valor) {
    const unidad = normalizarUnidadValidacion(valor);
    return unidad === "0" || unidad === "stk" || unidad.includes("stock") ||
      unidad.includes("stoc") || unidad.includes("stok");
  }

  const avisoStock = 'Las peticiones de STOCK las hará el jefe de Almacén. Solicita tu pedido con él.';
  function puedeCrearStock(usuario = usuarioActual(), instante = new Date()) {
    if (instante.getTime() < Date.parse('2026-12-16T00:00:00-07:00')) return true;
    const rol = normalizarUnidadValidacion(usuario?.rol || usuario?.rol_original);
    return usuario?.activo !== false && ['jefedealmacen','admin','administradordelsistema','superadmin'].includes(rol);
  }

  async function buscarAbiertasPorUnidad(unidad) {
    const client = getClient();
    const unidadLimpia = String(unidad || "").trim();
    if (!client) return { data: [], error: { message: "Sin conexión" } };
    if (!unidadLimpia || esUnidadStock(unidadLimpia)) return { data: [], error: null };

    const resultado = await client
      .from("peticiones")
      .select("*")
      .ilike("unidad", unidadLimpia)
      .in("estatus", ["Pendiente", "Revisado por almacen"])
      .or("rbac_cancelado.eq.false,rbac_cancelado.is.null")
      .order("created_at", { ascending: false })
      .limit(10);
    if (resultado.error) return resultado;
    return {
      data: (resultado.data || []).filter(function (peticion) {
        return normalizarUnidadValidacion(peticion.estado_autorizacion) !== "rechazada";
      }),
      error: null
    };
  }

  function mensajePeticionAbierta(unidad, peticionesAbiertas) {
    const abiertas = Array.isArray(peticionesAbiertas) ? peticionesAbiertas : [];
    const detalle = abiertas.slice(0, 5).map(function (peticion, indice) {
      const pedido = String(peticion.peticion || "Sin descripción").trim();
      return (indice + 1) + ". Estado: " + (peticion.estatus || "Pendiente") + "\n" + pedido;
    }).join("\n\n");
    const adicionales = abiertas.length > 5 ? "\n\nHay " + (abiertas.length - 5) + " petición(es) abierta(s) adicional(es)." : "";
    return "Ya hay " + (abiertas.length === 1 ? "una petición abierta" : abiertas.length + " peticiones abiertas") +
      " para la unidad " + String(unidad || "").trim() + ".\n\nQué está pedido:\n" + detalle + adicionales +
      "\n\nSugerencia: agrega los nuevos elementos a la petición ya abierta en lugar de crear otra.";
  }

  function puedeAgregarPedido(peticion) {
    if (!peticion || peticion.rbac_cancelado) return false;
    const modulo = peticion.origen_peticion === 'coordinador' ? 'Peticiones de Coordinadores' : 'Peticiones';
    const usuario = usuarioActual();
    const rol = global.ETRbac?.normal?.(usuario?.rol);
    const moduloCaptura = rol === 'tecnico' ? 'Peticiones' : 'Peticiones de Coordinadores';
    if (['tecnico','coordinador','coordinadorinfraestructura'].includes(rol) &&
        global.ETRbac.puede(usuario, moduloCaptura, 'crear') &&
        global.ETRbac.puede(usuario, modulo, 'ver', peticion)) return true;
    return Boolean(global.ETRbac?.puede(usuarioActual(), modulo, 'editar', peticion));
  }

  async function agregarPedido(id, payload) {
    const client = getClient();
    const fallo = message => ({data:null,error:{message}});
    if (!client) return fallo('Sin conexión');
    const nuevo = String(payload?.peticion || '').trim();
    if (!nuevo) return fallo('Escribe el nuevo pedido.');
    const actual = await client.from('peticiones').select('*').eq('id', id).single();
    if (actual.error) return actual;
    const p = actual.data;
    if (!puedeAgregarPedido(p)) return fallo('No tienes permiso para agregar pedidos a esta petición.');
    if (normalizarUnidadValidacion(p.unidad) !== normalizarUnidadValidacion(payload.unidad) ||
        !['Pendiente','Revisado por almacen'].includes(p.estatus) || normalizarUnidadValidacion(p.estado_autorizacion) === 'rechazada') return fallo('La petición ya no está abierta para esta unidad.');
    if (edicionSoloPropias() && !['tecnico','coordinador','coordinadorinfraestructura'].includes(global.ETRbac?.normal?.(usuarioActual()?.rol))) {
      const propias = await consultarPropias(id);
      if (propias.error || !propias.data.includes(id)) return fallo('Solo puedes agregar pedidos a peticiones que tú creaste.');
    }
    const unir = (anterior, adicional) => [anterior, String(adicional || '').trim()].filter(Boolean).join('\n');
    const cambios = {peticion:unir(p.peticion,nuevo),observaciones:unir(p.observaciones,payload.observaciones) || null,updated_at:new Date().toISOString()};
    let consulta = client.from('peticiones').update(cambios).eq('id', id);
    // Comparar la versión leída evita perder pedidos agregados por otra persona.
    for (const campo of ['peticion','observaciones','updated_at','estatus','estado_autorizacion','rbac_cancelado','unidad']) {
      consulta = p[campo] == null ? consulta.is(campo,null) : consulta.eq(campo,p[campo]);
    }
    const resultado = await consulta.select().single();
    if (resultado.error?.code === 'PGRST116') return fallo('La petición cambió mientras agregabas el pedido. Intenta nuevamente; tu captura se conserva.');
    return resultado;
  }

  let agregandoPedido = false;
  async function ofrecerAgregarPedido(payload, error) {
    if (agregandoPedido) return false;
    agregandoPedido = true;
    try { return await confirmarAgregarPedido(payload, error); }
    catch (error) { global.alert('No se pudo agregar el pedido: ' + error.message); return false; }
    finally { agregandoPedido = false; }
  }

  async function confirmarAgregarPedido(payload, error) {
    const abiertas = error?.peticionesAbiertas || [];
    const editables = abiertas.filter(puedeAgregarPedido);
    const seleccion = await global.ETFeedback.seleccionar({
      title:'Ya existe una petición abierta',
      message:mensajePeticionAbierta(payload.unidad, abiertas) + (editables.length ? '\n\nSe agregará:\n' + payload.peticion : '\n\nNo tienes permiso para modificar estas peticiones.'),
      options:editables.map(p => ({value:p.id,label:[p.fecha,p.peticion].filter(Boolean).join(' · ')})),
      label:'Petición a la que se agregará el pedido',
      confirmLabel:editables.length ? 'Agregar a la petición existente' : 'Entendido',
      cancelLabel:'Volver'
    });
    if (!seleccion || !editables.length) return false;
    const resultado = await agregarPedido(seleccion,payload);
    if (resultado.error) { global.alert('No se pudo agregar el pedido: ' + resultado.error.message); return false; }
    return true;
  }

  async function crear(payload) {
    if (esUnidadStock(payload?.unidad) && !puedeCrearStock()) return {data:null,error:{message:avisoStock}};
    const client = getClient();
    if (!client) return { data: null, error: { message: "Sin conexión" } };

    const abiertas = await buscarAbiertasPorUnidad(payload?.unidad);
    if (abiertas.error) return { data: null, error: abiertas.error };
    if (abiertas.data?.length) {
      return {
        data: null,
        error: {
          code: "PETICION_ABIERTA_UNIDAD",
          message: "Ya hay una petición abierta para esta unidad.",
          peticionesAbiertas: abiertas.data
        }
      };
    }

    return client
      .from("peticiones")
      .insert(payload)
      .select()
      .single();
  }

  async function actualizar(id, payload) {
    const client = getClient();
    if (!client) return { data: null, error: { message: "Sin conexión" } };
    if(edicionSoloPropias()) {
      const ownership=await consultarPropias(id);
      if(ownership.error || !ownership.data.includes(id))return {data:null,error:{message:'Solo puedes editar las peticiones que tú creaste. No se pudo confirmar tu autoría.'}};
    }

    return client
      .from("peticiones")
      .update(Object.assign({}, payload, { updated_at: new Date().toISOString() }))
      .eq("id", id)
      .select()
      .single();
  }

  async function eliminar(id) {
    const client = getClient();
    if (!client) return { error: { message: "Sin conexión" } };
    if(edicionSoloPropias()) {
      const ownership=await consultarPropias(id);
      if(ownership.error || !ownership.data.includes(id))return {error:{message:'Solo puedes eliminar las peticiones que tú creaste. No se pudo confirmar tu autoría.'}};
    }

    return client.from("peticiones").delete().eq("id", id);
  }

  async function actualizarAutorizacion(id, estado, usuario) {
    const client = getClient();
    if (!client) return { data: null, error: { message: "Sin conexión" } };
    return client
      .from("peticiones")
      .update({
        estado_autorizacion: estado,
        autorizada_por_id: usuario?.id || null,
        autorizada_por_nombre: usuario?.nombre || usuario?.usuario || null,
        autorizada_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq("id", id)
      .eq("origen_peticion", "coordinador")
      .select()
      .single();
  }

  function puedeGestionarCoordinador(peticion, usuario = usuarioActual()) {
    if (!peticion || peticion.origen_peticion !== 'coordinador' || peticion.rbac_cancelado) return false;
    if(Number(usuario?.permisos_version)===2)return global.ETRbac.puede(usuario,'Peticiones de Coordinadores','editar',peticion);
    if (!usuario?.id || usuario.activo === false || peticion?.origen_peticion !== 'coordinador') return false;
    const rol = String(usuario.rol || usuario.rol_original || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_-]+/g, '');
    if (!['superadmin','jefedealmacen','coordinador','coordinadorinfraestructura'].includes(rol)) return false;
    if (!global.ETPermissions?.puedeEditarModulo(usuario, 'Peticiones de Coordinadores')) return false;
    return ['superadmin','jefedealmacen'].includes(rol) || String(peticion.creada_por_id || '') === String(usuario.id);
  }

  async function gestionarCoordinador(id, payload, borrar = false) {
    const client = getClient(), usuario = usuarioActual();
    if (!client) return {error:{message:'Sin conexión'}};
    const actual = await client.from('peticiones').select('*').eq('id',id).eq('origen_peticion','coordinador').single();
    if (actual.error) return actual;
    if(Number(usuario?.permisos_version)===2 && borrar && !global.ETRbac.puede(usuario,'Peticiones de Coordinadores','eliminar',actual.data))return {error:{message:'Solicita una cancelación. Solo SuperAdmin y Administrador del Sistema pueden eliminar.'}};
    if (!puedeGestionarCoordinador(actual.data, usuario)) return {error:{message:'No tienes permiso para modificar esta captura.'}};
    const cambios = {};
    if (!borrar) {
      // Autoría, área y autorización se conservan; no aceptar campos ajenos al formulario.
      for (const campo of ['unidad','peticion','dependencia','observaciones']) cambios[campo] = String(payload?.[campo] || '').trim() || null;
      if (!cambios.unidad || !cambios.peticion) return {error:{message:'Completa la unidad y la petición.'}};
      cambios.updated_at = new Date().toISOString();
    }
    let consulta = client.from('peticiones');
    consulta = (borrar ? consulta.delete() : consulta.update(cambios)).eq('id',id).eq('origen_peticion','coordinador');
    // Volver a exigir la autoría al escribir, incluso si cambió desde que se abrió el formulario.
    const rol = String(usuario.rol || usuario.rol_original || '').toLowerCase();
    if (rol.includes('coordinador')) consulta = consulta.eq('creada_por_id',usuario.id);
    if (actual.data.updated_at) consulta = consulta.eq('updated_at',actual.data.updated_at);
    return consulta.select().single();
  }

  async function buscarUnidadParque(valorUnidad) {
    const client = getClient();
    if (!client || !valorUnidad) return null;

    const limpio = String(valorUnidad || "").trim();
    const digitos = limpio.replace(/\D/g, "");
    const sufijo = (digitos || limpio).slice(-4);
    const filtro = ["numero_economico", "numero_inventario", "unidad_patrulla"]
      .map(function (campo) { return campo + ".ilike.%" + sufijo; })
      .join(",");
    const { data, error } = await client
      .from("parque_vehicular")
      .select("*")
      .or(filtro)
      .order("numero_consecutivo", { ascending: true })
      .limit(1)
      .maybeSingle();

    return error ? null : data;
  }

  async function migrarDesdeLocalStorage() {
    if (localStorage.getItem("migracion_peticiones_v3")) return { migrados: 0 };

    const local = JSON.parse(localStorage.getItem("peticiones")) || [];
    if (!local.length) {
      localStorage.setItem("migracion_peticiones_v3", "true");
      return { migrados: 0 };
    }

    const client = getClient();
    if (!client) return { migrados: 0, error: "Sin conexión" };

    const registros = local.map(function (p) {
      return {
        fecha: p.fecha || new Date().toISOString().slice(0, 10),
        unidad: p.unidad,
        peticion: p.peticion,
        solicitante: p.solicitante,
        area: p.area,
        dependencia: p.dependencia || null,
        proveedor: p.proveedor || null,
        estatus: p.estatus || "Pendiente",
        observaciones: p.observaciones || null
      };
    });

    const { error } = await client.from("peticiones").insert(registros);
    if (error) return { migrados: 0, error: error.message };

    localStorage.removeItem("peticiones");
    localStorage.setItem("migracion_peticiones_v3", "true");
    return { migrados: registros.length };
  }

  global.ETPeticiones = {
    puedeCrearStock, avisoStock,
    puedeAgregarPedido,
    agregarPedido,
    ofrecerAgregarPedido,
    puedeGestionarCoordinador,
    actualizarCoordinador: (id, payload) => gestionarCoordinador(id, payload),
    eliminarCoordinador: id => gestionarCoordinador(id, null, true),
    edicionSoloPropias,
    puedeEditarPropia,
    cargarPropias,
    listar,
    listarPeticionesCoordinadores,
    listarPorAreas,
    buscarAbiertasPorUnidad,
    mensajePeticionAbierta,
    crear,
    actualizar,
    eliminar,
    actualizarAutorizacion,
    buscarUnidadParque,
    migrarDesdeLocalStorage
  };
})(window);
