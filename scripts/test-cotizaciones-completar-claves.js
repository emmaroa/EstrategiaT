const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const catalogo=require('../js/services/dependencias-cotizaciones.js');
let sesion=true,conflicto=false,writes=[];
const filas=[{id:'aceite',materiales:[{item:'Aceite motor'}],partida:null},{id:'ligera',unidad:'3332',materiales:[{item:'Buje'}],partida:''},{id:'asignada',partida:'29801'},{id:'cancelada',rbac_cancelado:true,partida:null}];
const client={rpc:async()=>({data:sesion?{id:'admin'}:null}),from(tabla){let cambio,filters=[];const q={order(){return q;},range:async()=>({data:tabla==='parque_vehicular'?[{id:'u',numero_economico:'3332',combustible:'Gasolina'}]:filas}),update(v){cambio=v;return q;},eq(k,v){filters.push([k,v]);return q;},is(k,v){filters.push([k,v]);return q;},select(){if(!cambio)return q;writes.push({cambio,filters});return Promise.resolve({data:conflicto?[]:[{id:filters.find(f=>f[0]==='id')[1],partida:cambio.partida}]});}};return q;}};
const window={supabaseClient:client,ETDependenciasCotizaciones:catalogo,ETRbac:{puede:(u,m,a,r)=>!r?.rbac_cancelado}};
vm.runInNewContext(fs.readFileSync('js/services/cotizaciones-almacen.service.js','utf8'),{window});
(async()=>{
 const ejecutar=window.ETCotizacionesAlmacen.completarClavesPresupuestales;
 const r=await ejecutar();assert.equal(r.asignadas,2);assert.equal(r.pendientes,1);
 assert.deepEqual(writes.map(w=>w.cambio.partida),['26102','29601']);
 assert.ok(writes.every(w=>w.filters.some(f=>f[0]==='partida')));
 assert.ok(writes.every(w=>!('dependencia' in w.cambio)));
 conflicto=true;assert.equal((await ejecutar()).asignadas,0);
 sesion=false;await assert.rejects(ejecutar(),/sesión/);
 const html=fs.readFileSync('modulos/peticiones.html','utf8');
 for(const s of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(s[1]);
 console.log('Claves: reglas existentes, preservación, canceladas, concurrencia y sesión verificadas.');
})().catch(e=>{console.error(e);process.exitCode=1;});
