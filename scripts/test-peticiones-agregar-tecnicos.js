const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const ctx={};vm.runInNewContext(fs.readFileSync('js/core/rbac.js','utf8'),ctx);
let usuario={id:id(1),rol:'Técnico',activo:true,modulos_permitidos:['Peticiones','Peticiones de Coordinadores']};
const window={ETRbac:ctx.ETRbac};
vm.runInNewContext(fs.readFileSync('js/services/peticiones.service.js','utf8'),{window,localStorage:{getItem:()=>JSON.stringify(usuario)}});
const ajena={id:id(10),rbac_creado_por:id(9),estatus:'Pendiente'};
assert.equal(window.ETPeticiones.puedeAgregarPedido(ajena),true);
assert.equal(ctx.ETRbac.puede(usuario,'Peticiones','editar',ajena),false);
assert.equal(window.ETPeticiones.puedeAgregarPedido({...ajena,rbac_cancelado:true}),false);
usuario.permisos_excepciones={Peticiones:{crear:false}};
assert.equal(window.ETPeticiones.puedeAgregarPedido(ajena),false);
for(const rol of ['Coordinador','Coordinador Infraestructura']) {
 usuario.permisos_excepciones={};usuario.rol=rol;
 for(const origen_peticion of ['normal','coordinador']) {
  assert.equal(window.ETPeticiones.puedeAgregarPedido({...ajena,origen_peticion}),true);
  assert.equal(ctx.ETRbac.puede(usuario,origen_peticion==='normal'?'Peticiones':'Peticiones de Coordinadores','editar',ajena),false);
 }
 usuario.permisos_excepciones={'Peticiones de Coordinadores':{crear:false}};
 assert.equal(window.ETPeticiones.puedeAgregarPedido(ajena),false);
}
(async()=>{
 const db=new PGlite();
 try {
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE SCHEMA et_privado;
   CREATE TABLE usuarios(id uuid PRIMARY KEY,usuario text,rol text,activo boolean,password text,modulos_permitidos jsonb);
   CREATE TABLE et_privado.sesiones_aplicacion(token_hash bytea PRIMARY KEY,usuario_id uuid,expira_en timestamptz);
   CREATE TABLE peticiones(id uuid PRIMARY KEY,unidad text,peticion text,observaciones text,estatus text,origen_peticion text,estado_autorizacion text,creada_por_id uuid,updated_at timestamptz);
   GRANT USAGE ON SCHEMA public TO anon;GRANT ALL ON usuarios,peticiones TO anon;
   ALTER TABLE peticiones ENABLE ROW LEVEL SECURITY;CREATE POLICY base ON peticiones FOR ALL TO anon USING(true) WITH CHECK(true);`);
  for(const [n,rol] of [[1,'Técnico'],[2,'Consulta'],[3,'Coordinador'],[4,'Coordinador Infraestructura']]) {
   await db.query('INSERT INTO usuarios VALUES($1,$2,$3,true,\'test\',$4::jsonb)',[id(n),'u'+n,rol,JSON.stringify(['Peticiones','Peticiones de Coordinadores'])]);
   await db.query("INSERT INTO et_privado.sesiones_aplicacion VALUES(sha256(convert_to($1,'UTF8')),$2,now()+interval '1 hour')",['token'+n,id(n)]);
  }
  await db.query("INSERT INTO peticiones VALUES($1,'3332','Un buje','Urgente','Pendiente','normal','pendiente',$2,null)",[id(10),id(9)]);
  for(const file of ['070_roles_acciones_cancelaciones.sql','071_barrera_sesion_tablas.sql','077_administracion_roles.sql','084_agregar_pedidos_tecnicos.sql','084_agregar_pedidos_tecnicos.sql','085_agregar_pedidos_coordinadores.sql','085_agregar_pedidos_coordinadores.sql']) await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  const actor=async n=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.headers',$1,false)",[JSON.stringify({'x-et-session-token':'token'+n})]);await db.exec('SET ROLE anon');};
  const denegado=async sql=>{try{assert.equal((await db.query(sql)).rows.length,0);}catch(e){assert.match(e.message,/Sin permiso|row-level security|cancelado/);}};
  await actor(1);
  await db.exec("UPDATE peticiones SET peticion=peticion||E'\nFiltro',observaciones=observaciones||E'\nDos piezas',updated_at=now()");
  const fila=(await db.query('SELECT * FROM peticiones')).rows[0];
  assert.equal(fila.peticion,'Un buje\nFiltro');assert.equal(fila.observaciones,'Urgente\nDos piezas');assert.equal(fila.creada_por_id,id(9));
  for(const cambio of ["peticion='Reemplazo'","peticion=peticion||E'\nOtro',unidad='9999'","peticion=peticion||E'\nOtro',estatus='Cerrado'","peticion=peticion||E'\nOtro',observaciones='Borradas'","observaciones=observaciones||'extra'","peticion=peticion||E'\nOtro',rbac_cancelado=true"]) await denegado('UPDATE peticiones SET '+cambio+' RETURNING id');
  for(const n of [3,4]) {
   await actor(n);
   const antes=(await db.query('SELECT * FROM peticiones')).rows[0];
   await db.query("UPDATE peticiones SET peticion=peticion||chr(10)||'Nuevo art?culo' RETURNING id");
   const despues=(await db.query('SELECT * FROM peticiones')).rows[0];
   assert.equal(despues.peticion,antes.peticion+'\nNuevo art?culo');
   assert.equal(despues.creada_por_id,id(9));
   await denegado("UPDATE peticiones SET peticion='Reemplazo' RETURNING id");
   await denegado("UPDATE peticiones SET peticion=peticion||chr(10)||'Otro',unidad='9999' RETURNING id");
  }
  for(const n of [2,999]){await actor(n);await denegado("UPDATE peticiones SET peticion=peticion||E'\nOtro' RETURNING id");}
  await db.exec('RESET ROLE;ALTER TABLE usuarios DISABLE TRIGGER rbac_escritura');
  await db.query(`UPDATE usuarios SET permisos_excepciones='{"Peticiones":{"crear":false}}' WHERE id=$1`,[id(1)]);
  await db.exec('ALTER TABLE usuarios ENABLE TRIGGER rbac_escritura');
  await actor(1);await denegado("UPDATE peticiones SET peticion=peticion||E'\nOtro' RETURNING id");
  await db.exec('RESET ROLE;ALTER TABLE usuarios DISABLE TRIGGER rbac_escritura;UPDATE usuarios SET permisos_excepciones=\'{}\';ALTER TABLE usuarios ENABLE TRIGGER rbac_escritura;ALTER TABLE peticiones DISABLE TRIGGER rbac_escritura;UPDATE peticiones SET rbac_cancelado=true;ALTER TABLE peticiones ENABLE TRIGGER rbac_escritura');
  for(const n of [1,3,4]) {await actor(n);await denegado("UPDATE peticiones SET peticion=peticion||E'\nOtro' RETURNING id");}
  console.log('Pedidos de técnicos: anexado ajeno, contenido preservado, RLS, roles, revocación, canceladas e idempotencia aprobados.');
 }finally{await db.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
