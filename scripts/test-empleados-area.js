const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
let escrito;
const window={supabaseClient:{from(){const q={insert(v){escrito=v;return q;},update(v){escrito=v;return q;},select(){return q;},eq(){return q;},single:async()=>({data:escrito})};return q;}}};
vm.runInNewContext(fs.readFileSync('js/services/tramites-administrativos.service.js','utf8'),{window});
(async()=>{
 const api=window.ETTramitesAdministrativos;
 assert.equal(api.areasTrabajo.length,10);
 for(const area of api.areasTrabajo){await api.crearEmpleado({num_empleado:'1',nombre:'Prueba',area_trabajo:area});assert.equal(escrito.area_trabajo,area);}
 await api.actualizarEmpleado('1',{area_trabajo:'Gasolina'});assert.equal(escrito.area_trabajo,'Gasolina');
 await api.actualizarEmpleado('1',{});assert.equal(Object.hasOwn(escrito,'area_trabajo'),false,'Otros formularios no borran el área');
 await api.actualizarEmpleado('1',{area_trabajo:null});assert.equal(escrito.area_trabajo,null);
 assert.ok((await api.actualizarEmpleado('1',{area_trabajo:'Otra'})).error);
 for(const file of ['modulos/empleados.html','modulos/tramites-administrativos.html'])for(const s of fs.readFileSync(file,'utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(s[1]);
 const db=new PGlite();try{
  await db.exec("CREATE TABLE empleados(id integer PRIMARY KEY,nombre text);INSERT INTO empleados VALUES(1,'Existente')");
  const sql=fs.readFileSync('supabase/migrations/089_empleados_area_trabajo.sql','utf8');await db.exec(sql);await db.exec(sql);
  assert.equal((await db.query('SELECT area_trabajo FROM empleados')).rows[0].area_trabajo,null);
  for(const area of api.areasTrabajo)await db.query('UPDATE empleados SET area_trabajo=$1',[area]);
  await assert.rejects(db.query("UPDATE empleados SET area_trabajo='Otra'"),/empleados_area_trabajo_valida/);
 }finally{await db.close();}
 console.log('Empleados: diez áreas, altas, edición, preservación y validación SQL aprobadas.');
})().catch(e=>{console.error(e);process.exitCode=1;});
