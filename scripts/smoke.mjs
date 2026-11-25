import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { request as httpRequest } from 'node:http';

const base = process.env.API_URL || 'http://localhost:4000/api';
let checks = 0;
async function request(path, token, {method='GET',body,status=200} = {}) {
  const headers = token ? {authorization:`Bearer ${token}`} : {};
  if (body && !(body instanceof FormData)) headers['content-type']='application/json';
  const response = await fetch(`${base}${path}`,{method,headers,body:body instanceof FormData ? body : body ? JSON.stringify(body) : undefined});
  assert.equal(response.status,status,`${method} ${path}: ${response.status} ${response.status !== status ? await response.text() : ''}`);
  checks++;
  return response;
}
const login = async (username,password) => (await (await request('/auth/login',null,{method:'POST',body:{username,password}})).json()).token;
const ana = await login('demo-ana','DemoAna123!');
const luis = await login('demo-luis','DemoLuis123!');
const create = async (token,name,type='folder',parentId=null) => (await (await request('/drive',token,{method:'POST',status:201,body:{name,type,parentId}})).json()).node;
const folder = await create(ana,`smoke-${Date.now()}`);
try {
  await request('/drive',null,{status:401});
  await request(`/drive/${folder.id}`,luis,{status:404});
  await request('/drive',ana,{method:'POST',body:{name:folder.name,type:'folder'},status:409});
  const nested = await create(ana,'Subcarpeta','folder',folder.id);
  await request(`/drive/${folder.id}/shares`,ana,{method:'PUT',body:{username:'demo-luis',role:'read'},status:204});
  const nestedShares = async () => (await request(`/drive/${nested.id}/shares`,ana)).json();
  const inherited = role => [{username:'demo-luis',role,sourceId:folder.id,sourceName:folder.name}];
  assert.deepEqual(await nestedShares(),{shares:[],inheritedShares:inherited('read')});
  await request(`/drive/${nested.id}/shares`,luis,{status:403});
  const shared = await (await request('/drive?shared=true',luis)).json();
  assert.ok(shared.nodes.some(n => n.id === folder.id));
  await request(`/drive?parentId=${folder.id}`,luis);
  await request(`/drive/${nested.id}`,luis);
  await request(`/drive/${nested.id}`,luis,{method:'PATCH',body:{name:'Prohibido'},status:403});
  await request(`/drive/${nested.id}`,luis,{method:'DELETE',status:403});
  await request('/drive',luis,{method:'POST',body:{name:'Prohibido',type:'folder',parentId:folder.id},status:403});
  await request(`/drive/${folder.id}/shares`,luis,{method:'PUT',body:{username:'demo-ana',role:'edit'},status:403});
  const file = await create(ana,'prueba.txt','file',nested.id);
  await request(`/drive/${file.id}/download`,ana,{status:409});
  const content = 'NewDrive: contenido de prueba con acentos áéíóú.';
  const form = new FormData(); form.append('file',new Blob([content],{type:'text/plain'}),'prueba.txt');
  await request(`/drive/${file.id}/content`,ana,{method:'PUT',body:form,status:202});
  let ready = false;
  for (let i=0;i<40;i++) {
    const {node} = await (await request(`/drive/${file.id}`,ana)).json();
    if (node.status === 'ready') { ready=true;break; }
    await delay(500);
  }
  assert.ok(ready,'El worker debe subir a S3');
  assert.equal(await (await request(`/drive/${file.id}/download`,luis)).text(),content);
  await request(`/drive/${folder.id}/shares`,ana,{method:'PUT',body:{username:'demo-luis',role:'edit'},status:204});
  assert.deepEqual((await nestedShares()).inheritedShares,inherited('edit'));
  await request(`/drive/${nested.id}/shares`,ana,{method:'PUT',body:{username:'demo-luis',role:'read'},status:204});
  assert.equal((await (await request(`/drive/${folder.id}`,luis)).json()).node.role,'edit');
  assert.equal((await (await request(`/drive/${file.id}`,luis)).json()).node.role,'read');
  await request(`/drive/${file.id}`,luis,{method:'PATCH',body:{name:'Bloqueado.txt'},status:403});
  assert.deepEqual((await (await request(`/drive/${file.id}/shares`,ana)).json()).inheritedShares,
    [{username:'demo-luis',role:'read',sourceId:nested.id,sourceName:nested.name}]);
  await request(`/drive/${nested.id}/shares/demo-luis`,ana,{method:'DELETE',status:204});
  await request(`/drive/${file.id}`,luis,{method:'PATCH',body:{name:'renombrado.txt'}});
  const contributed = await create(luis,'Aporte','folder',nested.id);
  assert.equal(contributed.ownerId,folder.ownerId);
  await request(`/drive/${contributed.id}`,luis,{method:'DELETE',status:204});
  await request(`/drive/${folder.id}/shares/demo-luis`,ana,{method:'DELETE',status:204});
  assert.deepEqual((await nestedShares()).inheritedShares,[]);
  await request(`/drive/${file.id}/download`,luis,{status:404});
  const cancelled = await create(ana,'cancelado.txt','file',folder.id);
  await request(`/drive/${cancelled.id}`,ana,{method:'DELETE',status:204});
  const late = new FormData();late.append('file',new Blob(['cancelado']),'cancelado.txt');
  await request(`/drive/${cancelled.id}/content`,ana,{method:'PUT',body:late,status:404});
  await create(ana,'cancelado.txt','file',folder.id);
  // Mantiene el multipart abierto para cancelar durante la transferencia real.
  const interrupted = await create(ana,'interrumpido.bin','file',folder.id);
  const stream = httpRequest(`${base}/drive/${interrupted.id}/content`,{method:'PUT',headers:{
    authorization:`Bearer ${ana}`,'content-type':'multipart/form-data; boundary=smoke-boundary',
    'content-length':32 * 1024 * 1024,
  }});
  stream.on('error',() => {});
  stream.write('--smoke-boundary\r\nContent-Disposition: form-data; name="file"; filename="interrumpido.bin"\r\nContent-Type: application/octet-stream\r\n\r\n');
  stream.write(Buffer.alloc(256 * 1024));
  await delay(150);
  await request(`/drive/${interrupted.id}`,ana,{method:'DELETE',status:204});
  stream.destroy();
  await request(`/drive/${interrupted.id}`,ana,{status:404});
  await request(`/drive/${folder.id}`,ana,{method:'DELETE',status:204});
  await request(`/drive/${file.id}`,ana,{status:404});
  await request(`/drive/${nested.id}`,ana,{status:404});
  console.log(`OK: ${checks} comprobaciones HTTP, S3/SQS, permisos heredados, edición, revocación y cancelación.`);
} finally {
  const response = await fetch(`${base}/drive/${folder.id}`,{method:'DELETE',headers:{authorization:`Bearer ${ana}`}});
  assert.ok([204,404].includes(response.status),'Limpieza de datos de prueba');
}
