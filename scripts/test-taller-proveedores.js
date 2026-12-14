const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
(async()=>{
 const select={value:'',innerHTML:'',options:[],appendChild(o){this.options.push(o);}};
 const ctx={document:{getElementById:()=>select,createElement:()=>({})},console,ingresosTaller:[],pendientesTaller:[],normalizarTaller:v=>String(v||'').toLowerCase(),cargarTodosTaller:async()=>({data:[{razon_social:'Taller',activo:true,notas:'Catalogo Control de Taller'},{razon_social:'General',activo:true,notas:null},{razon_social:'Inactivo',activo:false}]})};
 vm.runInNewContext(fs.readFileSync('js/services/control-taller-proveedores.js','utf8'),ctx);
 await ctx.cargarProveedoresCapturaTaller();assert.deepEqual(select.options.map(o=>o.value),['General','Taller']);
 const db=new PGlite();const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 try{
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE SCHEMA et_privado;
   CREATE TABLE usuarios(id uuid PRIMARY KEY,usuario text,rol text,activo boolean,password text,modulos_permitidos jsonb);
   CREATE TABLE et_privado.sesiones_aplicacion(token_hash bytea PRIMARY KEY,usuario_id uuid,expira_en timestamptz);
   CREATE TABLE proveedores(id uuid PRIMARY KEY,razon_social text,activo boolean,notas text);
   CREATE TABLE notificaciones(id uuid,usuario_id uuid,leida boolean,created_at timestamptz);
   GRANT USAGE ON SCHEMA public TO anon;GRANT ALL ON usuarios,proveedores TO anon;
   ALTER TABLE proveedores ENABLE ROW LEVEL SECURITY;CREATE POLICY base ON proveedores FOR ALL TO anon USING(true) WITH CHECK(true);`);
  for(const [n,rol] of [[1,'Coordinador'],[2,'Coordinador Infraestructura']]){
   await db.query(`INSERT INTO usuarios VALUES($1,$2,$3,true,'test','["Control de Taller"]')`,[id(n),'u'+n,rol]);
   await db.query("INSERT INTO et_privado.sesiones_aplicacion VALUES(sha256(convert_to($1,'UTF8')),$2,now()+interval '1 hour')",['token'+n,id(n)]);
  }
  await db.query("INSERT INTO proveedores VALUES($1,'General',true,null),($2,'Taller',true,'Catalogo Control de Taller')",[id(10),id(11)]);
  for(const file of ['070_roles_acciones_cancelaciones.sql','071_barrera_sesion_tablas.sql','073_optimizar_lecturas_rls.sql','077_administracion_roles.sql','079_proveedores_tecnicos_vales.sql','087_proveedores_coordinadores_taller.sql','087_proveedores_coordinadores_taller.sql'])await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  await db.exec(`ALTER TABLE usuarios DISABLE TRIGGER rbac_escritura;UPDATE usuarios SET permisos_excepciones='{"Control de Taller":{"ver":true}}';ALTER TABLE usuarios ENABLE TRIGGER rbac_escritura;`);
  const actor=async n=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.headers',$1,false)",[JSON.stringify({'x-et-session-token':'token'+n})]);await db.exec('SET ROLE anon');};
  for(const n of [1,2]){await actor(n);assert.equal((await db.query('SELECT * FROM proveedores')).rows.length,2);assert.equal((await db.query("UPDATE proveedores SET razon_social='Cambio' RETURNING id")).rows.length,0);}
  await db.exec(`RESET ROLE;ALTER TABLE usuarios DISABLE TRIGGER rbac_escritura;UPDATE usuarios SET permisos_excepciones='{"Control de Taller":{"ver":false}}';ALTER TABLE usuarios ENABLE TRIGGER rbac_escritura;`);
  for(const n of [1,2,999]){await actor(n);assert.equal((await db.query('SELECT * FROM proveedores')).rows.length,0);}
  console.log('Proveedores de taller: catálogo compartido, activos, ambos coordinadores, RLS, revocación y solo consulta verificados.');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
