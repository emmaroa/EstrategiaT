(function(global){
 'use strict';
 const clave='et-ejercicio-activo';
 const ejercicios=[2026,2027];
 const operaciones=new Set(['peticiones','cotizaciones_almacen','requis_siif','oc_siif','sp_siif','requisiciones','requisiciones_siif','importaciones_siif','acuerdos','acuerdos_historial','eventos_calendario','ingresos_taller','ingresos_taller_pendientes','ordenes_trabajo','inventario_movimientos','vales','tramites_administrativos','periodos_tiempo_extra','tiempo_extra_empleados','tiempo_extra_detalles','cotizaciones_xml','cotizaciones_xml_conceptos','cotizaciones_xml_origen','solicitudes_compra','cotizaciones','ordenes_compra','notificaciones','auditoria','historial_kilometraje','historial_combustible','historial_llantas','mantenimiento_programado','flujo_tramites_siif','flujo_tramites_siif_historial','orden_trabajo_historial','orden_trabajo_labor','seguimiento_siif','reporte_control_area_unidades','reporte_control_area_dependencias','reporte_control_area_talleres','reporte_control_area_modelos','kardex_inventario']);
 const rpcOperaciones=new Set(['consultar_flujo_siif','historial_flujo_siif','mover_flujo_siif','listar_cotizaciones_xml','guardar_cotizacion_xml','historial_vale','registrar_movimiento_inventario','eliminar_ingreso_taller','solicitar_cancelacion','resolver_cancelacion','cancelar_registro_modulo']);
 operaciones.add('solicitudes_cancelacion');
 let comprobacion;
 function esOperacion(destino){const ruta=new URL(destino).pathname.split('/');return ruta[1]==='rest'&&ruta[2]==='v1'&&(operaciones.has(ruta[3])||(ruta[3]==='rpc'&&rpcOperaciones.has(ruta[4])));}
 function validarServidor(base,headers){
  if(actual()!==calendarioInicial){global.location.reload();return Promise.reject(new Error('Cambió el año. Se actualizará el ejercicio antes de continuar.'));}
  const cabeceras=new Headers(headers);cabeceras.set('Content-Type','application/json');
  if(!comprobacion)comprobacion=global.fetch(base+'/rest/v1/rpc/estado_ejercicio_anual',{method:'POST',headers:cabeceras,body:'{}'}).then(async r=>{
   if(!r.ok||Number(await r.json())!==anio)throw new Error('Falta aplicar la migración 088 de ejercicios anuales en Supabase. No se cargarán operaciones para evitar mezclar años.');
  }).catch(error=>{comprobacion=null;const aviso=global.document?.getElementById('avisoEjercicio');if(aviso)aviso.textContent=error.message;throw error;});
  return comprobacion;
 }
 function actual(){return Number(new Intl.DateTimeFormat('en',{timeZone:'America/Hermosillo',year:'numeric'}).format(new Date()));}
 function valido(anio){return ejercicios.includes(Number(anio));}
 function seleccionado(){
  try{const guardado=JSON.parse(global.localStorage.getItem(clave)||'null');if(guardado?.calendario===actual()&&valido(guardado.anio))return Number(guardado.anio);}catch(_){}
  return valido(actual())?actual():ejercicios[ejercicios.length-1];
 }
 // Cada documento conserva su ejercicio. Otra pestaña no cambia una escritura en curso.
 const anio=seleccionado();
 function elegir(valor){
  if(!valido(valor))return false;
  global.localStorage.setItem(clave,JSON.stringify({anio:Number(valor),calendario:actual()}));
  global.location.reload();return true;
 }
 function fecha(){
  const partes=new Intl.DateTimeFormat('en',{timeZone:'America/Hermosillo',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const mes=partes.find(p=>p.type==='month').value,dia=partes.find(p=>p.type==='day').value;
  return new Date(anio,Number(mes)-1,Math.min(Number(dia),new Date(anio,Number(mes),0).getDate()));
 }
 function inicializar(){
  if(!global.document||document.getElementById('selectorEjercicioGlobal'))return;
  const host=document.querySelector('.et-header-actions,.topbar,.et-module-header');if(!host)return;
  const label=document.createElement('label');label.id='selectorEjercicioGlobal';label.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap';
  const texto=document.createElement('span');texto.textContent='Ejercicio';
  const select=document.createElement('select');select.id='ejercicioGlobal';select.setAttribute('aria-label','Ejercicio de todos los módulos');
  for(const year of ejercicios){const option=document.createElement('option');option.value=String(year);option.textContent=String(year);select.append(option);}
  select.value=String(anio);
  select.addEventListener('change',()=>elegir(select.value));
  label.append(texto,select);host.append(label);
  const aviso=document.createElement('p');aviso.id='avisoEjercicio';aviso.setAttribute('role','status');aviso.style.cssText='margin:8px 0;font-size:.9rem';
  aviso.textContent='Ejercicio '+anio+' · Los movimientos y pendientes se consultan en su año de origen. Los catálogos se comparten entre años.';
  const cabecera=host.closest('header')||host;cabecera.insertAdjacentElement('afterend',aviso);
 }
 global.ETEjercicio={anio,actual,elegir,inicializar,fecha,esOperacion,validarServidor};
 global.addEventListener?.('DOMContentLoaded',inicializar);
 // Al iniciar un nuevo año, recargar al recuperar el foco evita continuar en el anterior por accidente.
 const calendarioInicial=actual();
 global.addEventListener?.('focus',()=>{if(actual()!==calendarioInicial)global.location.reload();});
 global.setInterval?.(()=>{if(actual()!==calendarioInicial&&!global.document?.hidden)global.location.reload();},60000);
})(window);
