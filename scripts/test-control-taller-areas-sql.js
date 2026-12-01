const fs=require('node:fs'),assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
(async()=>{
 const db=new PGlite();
 try {
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE SCHEMA et_privado;
   CREATE FUNCTION et_privado.rbac_actor() RETURNS jsonb LANGUAGE sql AS $$ SELECT nullif(current_setting('test.actor',true),'')::jsonb $$;
   CREATE FUNCTION et_privado.rbac_rol(text) RETURNS text LANGUAGE sql AS $$ SELECT replace(lower($1),' ','') $$;
   CREATE TABLE parque_vehicular(id text,numero_economico text,numero_inventario text,unidad_patrulla text,combustible text,descripcion text,grupo text,modelo text);
   INSERT INTO parque_vehicular(id,numero_economico,combustible,descripcion) VALUES ('e','E1','Eléctrico','Patrulla'),('g','G1','Gasolina','Patrulla'),('c','C1','Eléctrico','Recolector');
   CREATE TABLE ingresos_taller(id text,vehiculo_id text);
   INSERT INTO ingresos_taller VALUES('e','e'),('g','g'),('c','c');
   CREATE TABLE ingresos_taller_pendientes(id text,numero_economico text,unidad_descripcion text,area text);
   INSERT INTO ingresos_taller_pendientes VALUES('e','E1','Patrulla','Electricas'),('g','G1','Patrulla','Gasolina'),('c','C1','Recolector','Electricas'),('p','E999','Sin registro','Electricas');
   ALTER TABLE ingresos_taller ENABLE ROW LEVEL SECURITY;ALTER TABLE ingresos_taller_pendientes ENABLE ROW LEVEL SECURITY;
   CREATE POLICY base ON ingresos_taller FOR ALL TO anon USING(true) WITH CHECK(true);
   CREATE POLICY base ON ingresos_taller_pendientes FOR ALL TO anon USING(true) WITH CHECK(true);
   CREATE VIEW reporte_control_area_unidades WITH(security_invoker=true) AS SELECT p.id, CASE WHEN p.combustible='Eléctrico' THEN 'Electricas' ELSE 'Gasolina' END AS area FROM parque_vehicular p;
   GRANT USAGE ON SCHEMA public,et_privado TO anon;GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO anon;`);
  const sql=fs.readFileSync('supabase/migrations/086_control_taller_areas_coordinadores.sql','utf8');
  await db.exec(sql);await db.exec(sql);
  const actor=async(rol,areas)=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('test.actor',$1,false)",[JSON.stringify({rol,areas_permitidas:areas})]);await db.exec('SET ROLE anon');};
  const ids=async tabla=>(await db.query('SELECT id FROM '+tabla+' ORDER BY id')).rows.map(r=>r.id);
  for(const rol of ['Coordinador','Coordinador Infraestructura']) {
   for(const areas of [[' ELÉCTRICAS '],JSON.stringify(['Electricas']),'Electricas']) {
    await actor(rol,areas);
    assert.deepEqual(await ids('ingresos_taller'),['e']);
    assert.deepEqual(await ids('ingresos_taller_pendientes'),['e','p']);
    assert.deepEqual(await ids('reporte_control_area_unidades'),['e']);
    assert.equal((await db.query("UPDATE ingresos_taller SET vehiculo_id='e' WHERE id='g' RETURNING id")).rows.length,0);
    await assert.rejects(db.query("UPDATE ingresos_taller SET vehiculo_id='g' WHERE id='e'"),/row-level security/);
   }
   await actor(rol,['Gasolina']);assert.deepEqual(await ids('ingresos_taller'),['g']);
   await actor(rol,['Colectores']);assert.deepEqual(await ids('ingresos_taller'),['c']);assert.deepEqual(await ids('ingresos_taller_pendientes'),['c']);
   await actor(rol,['Electricas','Gasolina']);assert.deepEqual(await ids('ingresos_taller'),['e','g']);
   for(const areas of [[],null,'',{}]) {await actor(rol,areas);assert.deepEqual(await ids('ingresos_taller'),[]);}
  }
  await actor('SuperAdmin',[]);assert.equal((await ids('ingresos_taller')).length,3);
  console.log('Áreas de taller: coordinadores, asignaciones, pendientes, reportes, escritura e idempotencia aprobados.');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
