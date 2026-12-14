/**
 * Servicio de analítica para Dashboard ejecutivo
 */
(function (global) {
  function obtenerAnio(fecha) {
    if (!fecha) return "";
    const fechaCorta = String(fecha).split("T")[0];
    const valor = new Date(fechaCorta + "T00:00:00");
    return Number.isNaN(valor.getTime()) ? "" : valor.getFullYear().toString();
  }

  function obtenerFechaRegistro(item) {
    return item && (item.fecha_req || item.fecha || item.fecha_oc || item.fecha_sp) || "";
  }

  function obtenerMes(fecha) {
    if (!fecha) return "";
    const fechaCorta = String(fecha).split("T")[0];
    const d = new Date(fechaCorta + "T00:00:00");
    if (Number.isNaN(d.getTime())) return "";
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }

  function filtrarPorAnio(datos, anio) {
    if (!anio) return datos;
    return datos.filter(function (item) {
      return obtenerAnio(obtenerFechaRegistro(item)) === anio;
    });
  }

  function filtrarPorRango(datos, desde, hasta) {
    if (!desde && !hasta) return datos;
    return datos.filter(function (item) {
      const fecha = String(obtenerFechaRegistro(item)).split("T")[0];
      if (!fecha) return false;
      if (desde && fecha < desde) return false;
      if (hasta && fecha > hasta) return false;
      return true;
    });
  }

  function sumarMontos(datos) {
    return datos.reduce(function (suma, item) {
      return suma + Number(item.monto || 0);
    }, 0);
  }

  function agruparSuma(datos, campo) {
    const acumulado = {};
    datos.forEach(function (item) {
      const llave = item[campo] || "Sin dato";
      const monto = Number(item.monto || 0);
      acumulado[llave] = (acumulado[llave] || 0) + monto;
    });
    return acumulado;
  }

  function agruparConteo(datos, campo) {
    const acumulado = {};
    datos.forEach(function (item) {
      const llave = item[campo] || "Sin dato";
      acumulado[llave] = (acumulado[llave] || 0) + 1;
    });
    return acumulado;
  }

  function topN(objeto, limite) {
    limite = limite || 10;
    return Object.entries(objeto)
      .sort(function (a, b) { return b[1] - a[1]; })
      .slice(0, limite);
  }

  function normalizarTextoDashboard(valor) {
    return String(valor || "")
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function estaCanceladoDashboard(registro) {
    return [
      registro && registro.estatus,
      registro && registro.estatus_requisicion,
      registro && registro.estatus_oc,
      registro && registro.estatus_sp
    ].some(function (estatus) {
      return normalizarTextoDashboard(estatus).includes("cancelad");
    });
  }

  function calcularKPIs(datos) {
    const ahora = new Date();
    const anioActual = String(global.ETEjercicio?.anio || ahora.getFullYear());
    const mesActual = anioActual + "-" + String(ahora.getMonth() + 1).padStart(2, "0");

    const requisiciones = datos.requisiciones || [];
    const requisicionesOperativas = datos.requisicionesOperativas || requisiciones;
    const requisicionesParaKpi = requisiciones.filter(function (r) { return !estaCanceladoDashboard(r); });
    const requisicionesOperativasParaKpi = requisicionesOperativas.filter(function (r) {
      return !estaCanceladoDashboard(r);
    });
    const vales = datos.vales || [];
    const valesOperativos = datos.valesOperativos || vales;
    const peticiones = datos.peticiones || [];
    const parque = datos.parque || [];
    const usuarios = datos.usuarios || [];

    const aniosEnDatos = {};
    requisicionesParaKpi.forEach(function (r) {
      const anio = obtenerAnio(obtenerFechaRegistro(r));
      if (anio) aniosEnDatos[anio] = true;
    });
    const unSoloAnio = Object.keys(aniosEnDatos).length === 1
      ? Object.keys(aniosEnDatos)[0]
      : null;

    const costoAnual = unSoloAnio
      ? sumarMontos(requisicionesParaKpi)
      : sumarMontos(requisicionesParaKpi.filter(function (r) {
          return obtenerAnio(obtenerFechaRegistro(r)) === anioActual;
        }));

    const costoMensual = sumarMontos(
      requisicionesParaKpi.filter(function (r) {
        return obtenerMes(obtenerFechaRegistro(r)) === mesActual;
      })
    );

    const requisicionesActivas = requisicionesOperativasParaKpi.filter(function (r) {
      const estatus = normalizarTextoDashboard(r.estatus);
      return !["cancelado", "cerrado", "finalizado", "enviado", "entregado", "pagado", "rechazado", "rechazada"].includes(estatus);
    }).length;

    const requisicionesPorAutorizar = requisicionesOperativasParaKpi.filter(function (r) {
      const estatus = normalizarTextoDashboard(r.estatus);
      return estatus.includes("autorizar") || estatus.includes("pendiente") || estatus.includes("por revisar") || estatus.includes("revision");
    }).length;

    const requisicionesConXml = requisicionesOperativasParaKpi.filter(function (r) {
      return Boolean(r.numero_sp);
    }).length;

    const partesFrecuentes = topN(agruparConteo(vales, "refaccion"), 5);
    const serviciosFrecuentes = topN(agruparConteo(peticiones, "peticion"), 5);
    const reparacionesCostosas = requisiciones
      .slice()
      .sort(function (a, b) { return Number(b.monto || 0) - Number(a.monto || 0); })
      .slice(0, 5);

    return {
      unidades: parque.filter(function (u) { return normalizarTextoDashboard(u.estatus) !== "baja"; }).length,
      unidadesActivas: parque.filter(function (u) { return u.estatus === "ACTIVO"; }).length,
      unidadesTaller: parque.filter(function (u) { return u.estatus === "TALLER"; }).length,
      peticionesPendientes: peticiones.filter(function (p) { return p.estatus === "Pendiente"; }).length,
      peticionesPendientesProveedor: peticiones.filter(function (p) {
        return normalizarTextoDashboard(p.estatus) === "revisado por almacen";
      }).length,
      requisicionesActivas: requisicionesActivas,
      requisicionesPorAutorizar: requisicionesPorAutorizar,
      requisicionesConXml: requisicionesConXml,
      valesEmitidos: vales.length,
      valesActivos: valesOperativos.filter(function (v) {
        const estatus = String(v.estatus || "").trim().toLowerCase();
        return !["cancelado", "cerrado", "entregado", "finalizado"].includes(estatus);
      }).length,
      valesPendientes: valesOperativos.filter(function (v) { return v.estatus === "Pendiente"; }).length,
      usuariosActivos: usuarios.filter(function (u) { return u.activo === true; }).length,
      costoAnual: costoAnual,
      costoMensual: costoMensual,
      reqSinOC: requisicionesParaKpi.filter(function (r) { return !r.numero_oc; }).length,
      facturasPendientes: requisiciones.filter(function (r) {
        return !estaCanceladoDashboard(r) && !r.numero_sp;
      }).length,
      partesFrecuentes: partesFrecuentes,
      serviciosFrecuentes: serviciosFrecuentes,
      reparacionesCostosas: reparacionesCostosas,
      gastoPorMes: agruparSuma(requisiciones, "fecha"),
      gastoPorDependencia: agruparSuma(requisiciones, "dependencia"),
      gastoPorProveedor: agruparSuma(requisiciones, "proveedor"),
      gastoPorUnidad: agruparSuma(requisiciones, "unidad")
    };
  }

  global.ETDashboard = {
    obtenerAnio,
    obtenerMes,
    filtrarPorAnio,
    filtrarPorRango,
    sumarMontos,
    agruparSuma,
    agruparConteo,
    topN,
    calcularKPIs
  };
})(window);
