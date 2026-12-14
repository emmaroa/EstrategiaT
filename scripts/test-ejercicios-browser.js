const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');const root=path.resolve(__dirname,'..');
const fixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script>
window.solicitudes=[];
window.fetch=async(url,config={})=>{
 const year=Number(new Headers(config.headers).get('x-et-ejercicio'));solicitudes.push({url,year});
 if(url.endsWith('/estado_ejercicio_anual'))return new Response(JSON.stringify(localStorage.getItem('simularFallo')?{}:year),{status:localStorage.getItem('simularFallo')?404:200});
 return new Response(JSON.stringify(url.endsWith('/proveedores')?[{id:'catalogo'}]:year===2026?[{id:'pendiente2026'}]:[]));
};
window.supabase={createClient:(url,key,c)=>({leer:async tabla=>{const r=await c.global.fetch(url+'/rest/v1/'+tabla);return {status:r.status,data:await r.json()};}})};
</script><script src="/js/core/ejercicio.js"></script><script src="/js/core/supabase.js"></script></head><body><header class="topbar"><h1>Ejercicios</h1><div class="et-header-actions"></div></header></body></html>`;
const server=http.createServer((req,res)=>{res.setHeader('Content-Type',req.url.endsWith('.js')?'text/javascript;charset=utf-8':'text/html;charset=utf-8');if(['/js/core/ejercicio.js','/js/core/supabase.js'].includes(req.url))res.end(fs.readFileSync(path.join(root,req.url)));else res.end(fixture);});
let browser,socket;
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const temp=path.join(root,'.tmp-textos');fs.mkdirSync(temp,{recursive:true});const profile=fs.mkdtempSync(path.join(temp,'ejercicio-'));
 browser=spawn(process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--no-sandbox','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;!fs.existsSync(portFile);i++){if(i>100)throw Error('Browser timeout');await new Promise(r=>setTimeout(r,100));}
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0],targets=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 let id=0;const pendientes=new Map();socket.addEventListener('message',e=>{const v=JSON.parse(e.data);if(pendientes.has(v.id)){const [ok,no]=pendientes.get(v.id);pendientes.delete(v.id);v.error?no(Error(v.error.message)):ok(v.result);}});
 const send=(method,params={})=>new Promise((ok,no)=>{const key=++id;pendientes.set(key,[ok,no]);socket.send(JSON.stringify({id:key,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const listo=async year=>{for(let i=0;i<100;i++){try{if(await evaluate(`document.readyState==='complete' && document.getElementById('ejercicioGlobal')?.value==='${year}'`))return;}catch(_){}await new Promise(r=>setTimeout(r,100));}throw Error('No cargó el selector '+year);};
 await send('Page.enable');await send('Page.navigate',{url:origin});
 for(let i=0;i<100;i++){if(await evaluate('!!window.ETEjercicio'))break;await new Promise(r=>setTimeout(r,100));}
 await evaluate("localStorage.setItem('et-ejercicio-activo',JSON.stringify({anio:2026,calendario:ETEjercicio.actual()}))");
 await send('Page.navigate',{url:origin+'/modulo-a'});await listo(2026);
 assert.equal((await evaluate("supabaseClient.leer('peticiones')")).data.length,1);
 await evaluate("document.getElementById('ejercicioGlobal').value='2027';document.getElementById('ejercicioGlobal').dispatchEvent(new Event('change'))");await listo(2027);
 assert.equal((await evaluate("supabaseClient.leer('peticiones')")).data.length,0);
 assert.equal((await evaluate("supabaseClient.leer('proveedores')")).data.length,1);
 await send('Page.navigate',{url:origin+'/modulo-b'});await listo(2027);
 await evaluate("localStorage.setItem('simularFallo','1')");await send('Page.navigate',{url:origin+'/modulo-b'});await listo(2027);
 assert.equal((await evaluate("supabaseClient.leer('peticiones')")).status,503);
 assert.equal(await evaluate("solicitudes.some(r=>r.url.endsWith('/peticiones'))"),false,'Sin migración no consultar datos mezclados');
 console.log('Navegador: selector, cambio de año, persistencia entre módulos, cabecera, catálogos y servidor sin migración aprobados.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{socket?.close();browser?.kill();server.close();});
