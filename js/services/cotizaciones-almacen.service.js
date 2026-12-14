/**
 * Servicio de cotizaciones de artículos entregados al almacén.
 */
(function (global) {
  function getClient() {
    return global.supabaseClient || null;
  }

  function sinConexion() {
    return { data: null, error: { message: "Sin conexión" } };
  }

  function normalizarEstatus(valor) {
    return String(valor || "").normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  }

  function tieneRequisicion(cotizacion) {
    return Boolean(String(cotizacion && cotizacion.requisicion || "").trim()) ||
      normalizarEstatus(cotizacion && cotizacion.estatus).includes("requisicion generada");
  }

  function estaPendienteVincular(cotizacion) {
    return normalizarEstatus(cotizacion && cotizacion.estatus) !== "rechazada" &&
      !tieneRequisicion(cotizacion);
  }

  function resumirPendientesVincular(cotizaciones) {
    const pendientes = (Array.isArray(cotizaciones) ? cotizaciones : []).filter(estaPendienteVincular);
    let totalCentavos = 0;
    let importesOmitidos = 0;
    pendientes.forEach(function (cotizacion) {
      const monto = Number(cotizacion && cotizacion.total);
      if (cotizacion?.total == null || cotizacion.total === "" || !Number.isFinite(monto) || monto < 0) {
        importesOmitidos += 1;
        return;
      }
      totalCentavos += Math.round(monto * 100);
    });
    return {
      cantidad: pendientes.length,
      total: totalCentavos / 100,
      totalCentavos: totalCentavos,
      importesOmitidos: importesOmitidos,
      cotizaciones: pendientes
    };
  }

  async function listarPaginado(columnas, configurarConsulta) {
    const client = getClient();
    if (!client) return { data: [], error: { message: "Sin conexión" } };
    const registros = [];
    for (let desde = 0; ; desde += 1000) {
      let consulta = client.from("cotizaciones_almacen").select(columnas);
      consulta = typeof configurarConsulta === "function"
        ? configurarConsulta(consulta)
        : consulta.order("id", { ascending: false });
      const resultado = await consulta.range(desde, desde + 999);
      if (resultado.error) return { data: [], error: resultado.error };
      const bloque = resultado.data || [];
      registros.push.apply(registros, bloque);
      if (bloque.length < 1000) break;
    }
    return { data: registros, error: null };
  }

  async function listar() {
    return listarPaginado("*", function (consulta) {
      return consulta.order("created_at", { ascending: false })
        .order("id", { ascending: false });
    });
  }

  async function listarResumen() {
    return listarPaginado("id,requisicion,total,fecha_cotizacion,estatus", function (consulta) {
      return consulta.order("id", { ascending: true });
    });
  }

  async function listarPorProveedor(proveedor) {
    const client = getClient();
    if (!client) return { data: [], error: { message: "Sin conexión" } };
    const nombre = String(proveedor || "").trim();
    if (!nombre) return { data: [], error: null };
    const normalizar = valor => String(valor || "").trim().replace(/\s+/g, " ")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const esperado = normalizar(nombre);
    // Admitir espacios repetidos sin confundir proveedores con nombres similares.
    const patron = nombre.replace(/[\\%_]/g, "\\$&").replace(/\s+/g, "%");
    const registros = [];
    for (let desde = 0; ; desde += 1000) {
      const resultado = await client.from("cotizaciones_almacen").select("*")
        .ilike("proveedor", patron).order("created_at", { ascending: false })
        .order("id", { ascending: false }).range(desde, desde + 999);
      if (resultado.error) return { data: [], error: resultado.error };
      registros.push(...(resultado.data || []).filter(item => normalizar(item.proveedor) === esperado));
      if ((resultado.data || []).length < 1000) break;
    }
    return { data: registros, error: null };
  }

  async function listarPorPeticiones(ids) {
    const client = getClient();
    if (!client) return { data: [], error: { message: "Sin conexión" } };
    const peticiones = Array.isArray(ids) ? ids.filter(Boolean) : [];
    if (!peticiones.length) return { data: [], error: null };

    return client
      .from("cotizaciones_almacen")
      .select("id,peticion_id,estatus,origen")
      .in("peticion_id", peticiones);
  }

  async function crear(payload) {
    const client = getClient();
    if (!client) return sinConexion();

    return client
      .from("cotizaciones_almacen")
      .insert(payload)
      .select()
      .single();
  }

  async function actualizar(id, payload, proveedor) {
    const client = getClient();
    if (!client) return sinConexion();

    return client
      .from("cotizaciones_almacen")
      .update(payload)
      .eq("id", id)
      .eq("proveedor", String(proveedor || "").trim())
      .select()
      .single();
  }

  async function crearDesdePeticion(peticion) {
    const unidadParque = await buscarUnidadParque(peticion.unidad);
    return crear({
      peticion_id: peticion.id,
      proveedor: String(peticion.proveedor || "").trim(),
      fecha_entrega: new Date().toISOString().slice(0, 10),
      unidad: String(peticion.unidad || "").trim(),
      unidad_id: unidadParque?.id || null,
      numero_serie: unidadParque?.serie || unidadParque?.vin || null,
      dependencia: unidadParque?.dependencia || peticion.dependencia || null,
      materiales: [{
        cantidad: 1,
        item: String(peticion.peticion || "").trim(),
        precio_unitario: 0
      }],
      observaciones: "Generada desde la petición de " + String(peticion.solicitante || "").trim(),
      origen: "Desde petición",
      estatus: "Pendiente de revisión"
    });
  }

  function normalizarClaveUnidad(valor) {
    return String(valor || "")
      .trim()
      .toLocaleLowerCase("es")
      .replace(/[^a-z0-9]/g, "");
  }

  async function buscarUnidadesParque(valor) {
    const client = getClient();
    const buscado = String(valor || "").trim();
    if (!client || !buscado || /^(0|stock)$/i.test(buscado)) return [];

    const data = [];
    for (let desde = 0; ; desde += 1000) {
      const pagina = await client.from("parque_vehicular")
        .select("id,numero_economico,numero_inventario,unidad_patrulla,serie,vin,dependencia,descripcion,grupo,combustible,modelo")
        .order("id", { ascending: true }).range(desde, desde + 999);
      if (pagina.error) throw new Error("No se pudo consultar el parque vehicular: " + pagina.error.message);
      data.push(...(pagina.data || []));
      if ((pagina.data || []).length < 1000) break;
    }
    const clave = normalizarClaveUnidad(buscado);
    if (!clave) return [];

    const porNumeroEconomico = data.filter(function (unidad) {
      return normalizarClaveUnidad(unidad.numero_economico) === clave;
    });
    if (porNumeroEconomico.length) return porNumeroEconomico;

    const coincidenciasExactas = (data || []).filter(function (unidad) {
      return [unidad.numero_economico, unidad.numero_inventario, unidad.unidad_patrulla]
        .some(function (campo) { return normalizarClaveUnidad(campo) === clave; });
    });
    if (coincidenciasExactas.length) return coincidenciasExactas;

    // Dos o más caracteres permiten buscar por los últimos dígitos sin
    // convertir una sola tecla en una consulta ambigua de toda la flotilla.
    if (clave.length < 2) return [];
    return (data || []).filter(function (unidad) {
      return [unidad.numero_economico, unidad.numero_inventario, unidad.unidad_patrulla]
        .some(function (campo) { return normalizarClaveUnidad(campo).endsWith(clave); });
    });
  }

  async function buscarUnidadParque(valor) {
    const coincidencias = await buscarUnidadesParque(valor);
    return coincidencias.length === 1 ? coincidencias[0] : null;
  }

  async function actualizarDatosInternos(id, payload) {
    const client = getClient();
    if (!client) return sinConexion();

    return client
      .from("cotizaciones_almacen")
      .update({
        partida: payload.partida || null,
        requisicion: payload.requisicion || null,
        estatus: payload.requisicion
          ? "Requisición generada"
          : (payload.estatus === "Requisición generada" ? "Validada" : payload.estatus)
      })
      .eq("id", id)
      .select()
      .single();
  }

  async function actualizarInterna(id, payload) {
    const client = getClient();
    if (!client) return sinConexion();

    return client
      .from("cotizaciones_almacen")
      .update(payload)
      .eq("id", id)
      .select()
      .single();
  }

  global.ETCotizacionesAlmacen = {
    completarClavesPresupuestales,
    listar,
    listarResumen,
    listarPorProveedor,
    listarPorPeticiones,
    crear,
    actualizar,
    crearDesdePeticion,
    buscarUnidadesParque,
    buscarUnidadParque,
    tieneRequisicion,
    estaPendienteVincular,
    resumirPendientesVincular,
    actualizarDatosInternos,
    actualizarInterna
  };

  async function completarClavesPresupuestales() {
    const client=getClient();
    if(!client)throw new Error('Sin conexión');
    const perfil=await client.rpc('obtener_perfil_acceso');
    if(perfil.error||!perfil.data)throw new Error('Inicia sesión para asignar las claves presupuestales.');
    if(!global.ETRbac?.puede(perfil.data,'Gestión de Cotizaciones','editar'))throw new Error('No tienes permiso para asignar claves.');
    const listado=await listar();if(listado.error)throw listado.error;
    const unidades=[];
    for(let desde=0;;desde+=1000){
      const r=await client.from('parque_vehicular').select('*').order('id').range(desde,desde+999);
      if(r.error)throw r.error;unidades.push(...r.data);if(r.data.length<1000)break;
    }
    const resumen={asignadas:0,reglaGeneral:0,pendientes:0,errores:[]};
    for(const cotizacion of listado.data){
      if(String(cotizacion.partida||'').trim())continue;
      if(!global.ETRbac.puede(perfil.data,'Gestión de Cotizaciones','editar',cotizacion)){resumen.pendientes++;continue;}
      const clave=normalizarClaveUnidad(cotizacion.unidad);
      const matches=clave&&!['stock','0','sn'].includes(clave)?unidades.filter(u=>[u.numero_economico,u.numero_inventario,u.unidad_patrulla].some(v=>normalizarClaveUnidad(v)===clave)):[];
      const clasificacion=global.ETDependenciasCotizaciones.completarFaltantes(cotizacion,matches.length===1?matches[0]:null);
      let q=client.from('cotizaciones_almacen').update({partida:clasificacion.partida,updated_at:new Date().toISOString()}).eq('id',cotizacion.id);
      for(const campo of ['partida','unidad','dependencia','materiales','observaciones','updated_at']){
        const valor=cotizacion[campo];q=valor==null?q.is(campo,null):q.eq(campo,typeof valor==='object'?JSON.stringify(valor):valor);
      }
      const r=await q.select('id,partida');
      if(r.error||r.data?.length!==1||r.data[0].partida!==clasificacion.partida){resumen.pendientes++;resumen.errores.push({folio:cotizacion.folio||cotizacion.id,motivo:r.error?.message||'El registro cambió; vuelve a intentar.'});continue;}
      resumen.asignadas++;if(clasificacion.reglaGeneral)resumen.reglaGeneral++;
    }
    return resumen;
  }
})(window);
