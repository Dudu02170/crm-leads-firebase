import { scenario, assert, By, until } from './support.js';
import { Key } from 'selenium-webdriver';
async function login(p,path='/'){
 await p.open(path);await p.fill('#login-email','qa@example.test');await p.fill('#login-pass','SenhaQA123!');
 await p.click('#auth-login button');await p.waitText('#user-chip','Pessoa QA');await p.waitText('#tbody','Ana QA');
}
scenario('credencial invalida apresenta erro',async p=>{
 await p.open();await p.fill('#login-email','errado@example.test');await p.fill('#login-pass','Invalida');
 await p.click('#auth-login button');await p.waitText('#auth-err','E-mail ou senha incorretos.');
});
scenario('busca filtra leads e apresenta estado vazio',async p=>{
 await login(p);await p.fill('#search','Bruno');
 assert.match(await p.text('#tbody'),/Bruno QA/);assert.doesNotMatch(await p.text('#tbody'),/Ana QA/);
 await p.fill('#search','inexistente-qa');await p.waitText('#tbody','Nenhum lead encontrado.');
});
scenario('status filtra leads fechados',async p=>{
 await login(p);await p.select('#filter-status','Fechado');
 assert.match(await p.text('#tbody'),/Bruno QA/);assert.doesNotMatch(await p.text('#tbody'),/Ana QA/);
});
scenario('cadastros consecutivos preservam leads existentes sem sobrescrever chaves',async p=>{
 await login(p);
 const seeded=await p.driver.executeScript('return structuredClone(window.__qaDb.leads)');
 const created=[];
 for(const [nome,ig] of [['Carla QA','@carla.qa'],['Daniel QA','@daniel.qa']]){
  await p.click('button[onclick="openModal()"]');
  await p.fill('#f-nome',nome);await p.fill('#f-ig',ig);
  await p.click('button[onclick="saveLead()"]');await p.waitText('#tbody',nome);
  created.push(nome);
  const persisted=await p.driver.executeScript('return structuredClone(window.__qaDb.leads)');
  assert.equal(Object.keys(persisted).length,Object.keys(seeded).length+created.length,
   'cada cadastro deve acrescentar um registro');
  for(const [id,lead] of Object.entries(seeded)){
   assert.deepEqual(persisted[id],lead,'cadastro alterou o lead preexistente '+id);
   await p.waitText('#tbody',lead.nome);
  }
  for(const createdName of created){
   assert.equal(Object.values(persisted).filter(l=>l.nome===createdName).length,1);
   await p.waitText('#tbody',createdName);
  }
 }
 const writes=await p.driver.executeScript("return window.__qaWrites.filter(x=>x.path.startsWith('leads/'))");
 assert.equal(writes.length,2,'dois cadastros devem gerar duas gravações de lead');
 assert.equal(new Set(writes.map(w=>w.path)).size,2,'cadastros devem usar chaves distintas');
 assert.ok(writes.every(w=>!Object.hasOwn(seeded,w.path.slice('leads/'.length))),
  'cadastros não podem reutilizar chaves dos dados iniciais');
});
scenario('instagram duplicado ignora maiusculas e arroba',async p=>{
 await login(p);await p.click('button[onclick="openModal()"]');
 await p.fill('#f-nome','Duplicada QA');await p.fill('#f-ig','ANA.QA');
 await p.click('button[onclick="saveLead()"]');await p.alert(/já cadastrado/);
 assert.equal(await p.driver.executeScript('return Object.keys(window.__qaDb.leads).length'),2);
 assert.equal(await p.driver.executeScript("return window.__qaWrites.filter(x=>x.path.startsWith('leads/')).length"),0);
});
scenario('editar status move lead para coluna correta do funil',async p=>{
 await login(p);await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.select('#f-status','Fechado');await p.click('button[onclick="saveLead()"]');
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 const columns=await p.driver.findElements(By.css('.kol'));
 let found=false;
 for(const col of columns){const text=await col.getText();if(text.toLocaleLowerCase('pt-BR').startsWith('fechado')){assert.match(text,/Ana QA/);found=true;}}
 assert.ok(found,'coluna Fechado existente');
});
scenario('cancelar exclusao preserva lead e confirmar remove',async p=>{
 await login(p);await p.click('button[onclick="deleteLead(\'qa1\')"]');
 await (await p.driver.wait(until.alertIsPresent(),10000)).dismiss();
 assert.equal(await p.driver.executeScript('return Object.keys(window.__qaDb.leads).length'),2);
 await p.click('button[onclick="deleteLead(\'qa1\')"]');await p.alert(/Remover/);
 await p.driver.wait(async()=>!(await p.text('#tbody')).includes('Ana QA'),10000);
 assert.equal(await p.driver.executeScript('return Object.keys(window.__qaDb.leads).length'),1);
});

const crmState=p=>p.driver.executeScript('return structuredClone({leads:window.__qaDb.leads,activity:window.__qaDb.activity})');
const crmWrites=p=>p.driver.executeScript("return window.__qaWrites.filter(w=>w.path.startsWith('leads/')||w.path.startsWith('activity/'))");
const leadEditPaths=id=>['nome','ig','wa','seg','status','interesse','cidade','data','proximoContato','notas','updatedAt'].map(key=>`leads/${id}/${key}`);
scenario('editar mantendo o proprio instagram atualiza somente o lead escolhido',async p=>{
 await login(p);const original=await crmState(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.fill('#f-nome','Ana Atualizada QA');await p.fill('#f-ig','@ANA.QA');
 await p.fill('#f-cidade','Cidade QA');await p.fill('#f-notas','Retorno fictício combinado');
 await p.click('button[onclick="saveLead()"]');await p.waitText('#tbody','Ana Atualizada QA');
 await p.driver.wait(()=>p.driver.executeScript("return !document.getElementById('modal-overlay').classList.contains('open')"),10000);
 const saved=await crmState(p);
 assert.equal(Object.keys(saved.leads).length,2,'editar não deve criar outro lead');
 assert.deepEqual(saved.leads.qa2,original.leads.qa2,'outro lead deve ser preservado');
 assert.equal(saved.leads.qa1.nome,'Ana Atualizada QA');assert.equal(saved.leads.qa1.ig,'@ANA.QA');
 assert.equal(saved.leads.qa1.cidade,'Cidade QA');assert.equal(saved.leads.qa1.notas,'Retorno fictício combinado');
 assert.equal(saved.leads.qa1.status,original.leads.qa1.status);
 const writes=await crmWrites(p);
 assert.deepEqual(writes.filter(w=>w.path.startsWith('leads/')).map(w=>w.path),leadEditPaths('qa1'));
 const activity=Object.values(saved.activity);
 assert.equal(activity.length,1);assert.equal(activity[0].who,'Pessoa QA');
 assert.match(activity[0].action,/editou.*Ana Atualizada QA/);
});
scenario('editar com instagram de outro lead rejeita sem alterar dados ou atividade',async p=>{
 await login(p);const original=await crmState(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.fill('#f-nome','Alteracao rejeitada QA');await p.fill('#f-ig','BRUNO.QA');
 await p.click('button[onclick="saveLead()"]');await p.alert(/já cadastrado/);
 assert.deepEqual(await crmState(p),original);
 assert.deepEqual(await crmWrites(p),[],'rejeição não deve gravar lead nem atividade');
 assert.equal(await p.driver.executeScript("return document.getElementById('modal-overlay').classList.contains('open')"),true);
});
scenario('cancelar edicao descarta rascunho e reabre valores persistidos',async p=>{
 await login(p);const original=await crmState(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.fill('#f-nome','Rascunho QA');await p.fill('#f-notas','Nota não salva');
 await p.select('#f-status','Perdido');
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 assert.deepEqual(await crmState(p),original);assert.deepEqual(await crmWrites(p),[]);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-nome')).getAttribute('value'),original.leads.qa1.nome);
 assert.equal(await (await p.element('#f-status')).getAttribute('value'),original.leads.qa1.status);
 assert.equal(await (await p.element('#f-notas')).getAttribute('value'),original.leads.qa1.notas||'');
});

scenario('busca status e segmento combinam filtros sem modificar leads ou atividade',async p=>{
 await login(p);
 const original=await crmState(p);
 const cases=[
  ['@ANA.QA','Prospect','Artesanato/Ateliê',['Ana QA']],
  ['@ANA.QA','Fechado','Artesanato/Ateliê',[]],
  ['QA','Fechado','Cutelaria',['Bruno QA']],
  ['QA','Fechado','Artesanato/Ateliê',[]],
  ['cUtElArIa','','Cutelaria',['Bruno QA']],
  ['','','Artesanato/Ateliê',['Ana QA']],
  ['','','',['Ana QA','Bruno QA']]
 ];
 for(const [query,status,segment,expected] of cases){
  await p.fill('#search',query);
  await p.select('#filter-status',status);
  await p.select('#filter-seg',segment);
  const context=JSON.stringify({query,status,segment});
  await p.driver.wait(async()=>{
   const names=await p.driver.findElements(By.css('#tbody .name-cell > div:last-child > div:first-child'));
   const actual=await Promise.all(names.map(e=>e.getText()));
   return JSON.stringify(actual)===JSON.stringify(expected);
  },10000,'filtros devem retornar exatamente os leads esperados: '+context);
  if(!expected.length)await p.waitText('#tbody','Nenhum lead encontrado.');
  assert.equal(await (await p.element('#search')).getAttribute('value'),query);
  assert.equal(await (await p.element('#filter-status')).getAttribute('value'),status);
  assert.equal(await (await p.element('#filter-seg')).getAttribute('value'),segment);
  assert.deepEqual(await crmState(p),original,'filtros alteraram dados: '+context);
  assert.deepEqual(await crmWrites(p),[],'filtros gravaram dados: '+context);
 }
});

async function contactDates(p){
 return p.driver.executeScript(`return [-1,0,1].map(offset=>{
  const date=new Date();date.setDate(date.getDate()+offset);
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 })`);
}
async function setNextContact(p,value){
 // ISO no controle nativo; o calendário visual/locale do Chrome não faz parte desta verificação.
 await p.driver.executeScript(`const field=document.getElementById('f-proximo');field.value=arguments[0];
  field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));`,value);
}
async function saveModal(p){
 await p.click('button[onclick="saveLead()"]');
 await p.driver.wait(()=>p.driver.executeScript("return !document.getElementById('modal-overlay').classList.contains('open')"),10000);
}
async function schedule(p,id,value){
 await p.click(`button[onclick="openModal('${id}')"]`);await setNextContact(p,value);await saveModal(p);
}
async function contactCell(p,id){
 const edit=await p.element(`button[onclick="openModal('${id}')"]`);
 return p.driver.executeScript('return arguments[0].closest("tr").querySelector(".next-contact").textContent',edit);
}

scenario('proximo contato salva e atualiza tabela e funil preservando outros leads',async p=>{
 await login(p);const original=await crmState(p),[,today,future]=await contactDates(p);
 await schedule(p,'qa1',today);
 assert.match(await contactCell(p,'qa1'),/Hoje/);
 await p.select('#filter-agenda','pendente');
 assert.equal((await p.driver.findElements(By.css('#tbody .name-cell'))).length,1);
 await p.waitText('#tbody','Ana QA');await p.select('#filter-agenda','');
 let saved=await crmState(p);
 assert.equal(saved.leads.qa1.proximoContato,today);assert.equal(saved.leads.qa1.data,original.leads.qa1.data);
 assert.deepEqual(saved.leads.qa2,original.leads.qa2);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),today);
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 const cards=await p.driver.findElements(By.css('.kcard'));
 const ana=await (async()=>{for(const card of cards)if((await card.getText()).includes('Ana QA'))return card;})();
 assert.ok(ana);assert.match(await ana.getText(),/Próximo contato: Hoje/);
 await ana.click();await setNextContact(p,future);await saveModal(p);
 await p.waitText('#kanban','Agendado');
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.match(await contactCell(p,'qa1'),/Agendado/,'voltar do funil deve mostrar a edição atual');
 saved=await crmState(p);assert.equal(saved.leads.qa1.proximoContato,future);
 assert.deepEqual(saved.leads.qa2,original.leads.qa2);assert.equal(Object.keys(saved.leads).length,2);
 assert.deepEqual((await crmWrites(p)).filter(w=>w.path.startsWith('leads/')).map(w=>w.path),[...leadEditPaths('qa1'),...leadEditPaths('qa1')]);
});

scenario('agenda combina atrasados futuros sem data e filtros existentes sem gravar',async p=>{
 await login(p);const [past,,future]=await contactDates(p);
 await schedule(p,'qa1',past);await schedule(p,'qa2',future);
 assert.equal((await crmState(p)).leads.qa2.seg,'Cutelaria','editar a agenda deve preservar segmento legado fora das opções fixas');
 await p.click('button[onclick="openModal()"]');
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),'');
 await p.fill('#f-nome','Carla Sem Agenda QA');await p.fill('#f-ig','@carla.agenda.qa');await saveModal(p);
 const before=await crmState(p),writes=await crmWrites(p);
 const cases=[
  ['pendente','','','',['Ana QA']],
  ['futuro','','','',['Bruno QA']],
  ['sem','','','',['Carla Sem Agenda QA']],
  ['pendente','Fechado','','',[]],
  ['futuro','Fechado','Cutelaria','Bruno',['Bruno QA']],
  ['futuro','','','Ana',[]],
  ['pendente','','Artesanato/Ateliê','Ana',['Ana QA']],
  ['','','','',['Ana QA','Bruno QA','Carla Sem Agenda QA']]
 ];
 for(const [agenda,status,segment,query,expected] of cases){
  await p.fill('#search',query);await p.select('#filter-status',status);
  await p.select('#filter-seg',segment);await p.select('#filter-agenda',agenda);
  const names=await p.driver.findElements(By.css('#tbody .name-cell > div:last-child > div:first-child'));
  assert.deepEqual((await Promise.all(names.map(e=>e.getText()))).sort(),expected.slice().sort());
  if(!expected.length)await p.waitText('#tbody','Nenhum lead encontrado.');
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 }
});

scenario('cancelar rascunho preserva agenda e limpar campo remove so o agendamento',async p=>{
 await login(p);const [,today,future]=await contactDates(p);await schedule(p,'qa1',today);
 const before=await crmState(p),writes=await crmWrites(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');await setNextContact(p,future);
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),today);
 await setNextContact(p,'');await saveModal(p);
 const after=await crmState(p);
 assert.equal(after.leads.qa1.proximoContato,'');assert.equal((await contactCell(p,'qa1')).trim(),'—');
 assert.deepEqual(after.leads.qa2,before.leads.qa2);
 for(const key of ['nome','ig','data','notas','status','interesse','cidade'])assert.equal(after.leads.qa1[key],before.leads.qa1[key]);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),'');
});

scenario('novo lead com agendamento preserva os preexistentes e reabre a data salva',async p=>{
 await login(p);const original=await crmState(p),[,,future]=await contactDates(p);
 await p.click('button[onclick="openModal()"]');
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),'');
 await p.fill('#f-nome','Carla Agendada QA');await p.fill('#f-ig','@carla.agendada.qa');
 await setNextContact(p,future);await saveModal(p);
 const saved=await crmState(p),entry=Object.entries(saved.leads).find(([,l])=>l.nome==='Carla Agendada QA');
 assert.ok(entry);assert.equal(entry[1].proximoContato,future);assert.ok(entry[1].createdAt);
 assert.equal(Object.keys(saved.leads).length,3);
 for(const [id,lead] of Object.entries(original.leads))assert.deepEqual(saved.leads[id],lead);
 assert.match(await contactCell(p,entry[0]),/Agendado/);
 await p.click(`button[onclick="openModal('${entry[0]}')"]`);
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),future);
 assert.equal(Object.values(saved.activity).length,1);
});

async function addScheduledLead(p,name,handle,date=''){
 await p.click('button[onclick="openModal()"]');await p.fill('#f-nome',name);await p.fill('#f-ig',handle);
 await setNextContact(p,date);await saveModal(p);
 const state=await crmState(p);return Object.keys(state.leads).find(id=>state.leads[id].ig===handle);
}
async function listedNames(p){
 const names=await p.driver.findElements(By.css('#tbody .name-cell > div:last-child > div:first-child'));
 return Promise.all(names.map(e=>e.getText()));
}
async function listedIds(p){
 const buttons=await p.driver.findElements(By.css('#tbody button[onclick^="openModal("]'));
 return Promise.all(buttons.map(async b=>(await b.getAttribute('onclick')).match(/openModal\('([^']+)'\)/)[1]));
}

scenario('fila por proximo contato combina filtros e restaura ordem recente sem gravar',async p=>{
 await login(p);const [past,today,future]=await contactDates(p);
 await schedule(p,'qa1',future);await schedule(p,'qa2',past);
 await addScheduledLead(p,'Carla Hoje QA','@carla.hoje.qa',today);
 await addScheduledLead(p,'Davi Sem Agenda QA','@davi.sem.qa');
 const before=await crmState(p),writes=await crmWrites(p);
 const recent=['Davi Sem Agenda QA','Carla Hoje QA','Bruno QA','Ana QA'];
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'updated');
 assert.deepEqual(await listedNames(p),recent);
 await p.select('#order-leads','proximo');
 const queue=['Bruno QA','Carla Hoje QA','Ana QA','Davi Sem Agenda QA'];
 assert.deepEqual(await listedNames(p),queue);
 await p.select('#filter-agenda','pendente');assert.deepEqual(await listedNames(p),['Bruno QA','Carla Hoje QA']);
 await p.select('#filter-status','Prospect');assert.deepEqual(await listedNames(p),['Carla Hoje QA']);
 await p.select('#filter-status','');await p.select('#filter-agenda','futuro');
 assert.deepEqual(await listedNames(p),['Ana QA']);
 await p.select('#filter-agenda','sem');assert.deepEqual(await listedNames(p),['Davi Sem Agenda QA']);
 await p.select('#filter-agenda','');await p.fill('#search','Carla');await p.select('#filter-seg','Artesanato/Ateliê');
 assert.deepEqual(await listedNames(p),['Carla Hoje QA']);
 await p.fill('#search','');await p.select('#filter-seg','');
 assert.deepEqual(await listedNames(p),queue);
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.deepEqual(await listedNames(p),queue);
 await p.select('#order-leads','updated');assert.deepEqual(await listedNames(p),recent);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
});

scenario('fila desempata por nome e id e reposiciona somente o lead editado',async p=>{
 await login(p);const [,today,future]=await contactDates(p);
 await schedule(p,'qa1',today);await schedule(p,'qa2',today);
 const anotherAna=await addScheduledLead(p,'Ana QA','@ana.agenda.dupla.qa',today);
 const before=await crmState(p),writes=await crmWrites(p);
 await p.select('#order-leads','proximo');
 assert.deepEqual(await listedIds(p),['qa1',anotherAna,'qa2']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await schedule(p,'qa1',future);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.deepEqual(await listedIds(p),[anotherAna,'qa2','qa1']);
 const edited=await crmState(p);
 assert.equal(edited.leads.qa1.proximoContato,future);
 assert.deepEqual(edited.leads.qa2,before.leads.qa2);assert.deepEqual(edited.leads[anotherAna],before.leads[anotherAna]);
 await schedule(p,'qa2','');assert.deepEqual(await listedIds(p),[anotherAna,'qa1','qa2']);
 const saved=await crmState(p);
 assert.equal(saved.leads.qa2.proximoContato,'');assert.deepEqual(saved.leads[anotherAna],before.leads[anotherAna]);
 const newWrites=(await crmWrites(p)).slice(writes.length).filter(w=>w.path.startsWith('leads/'));
 assert.deepEqual(newWrites.map(w=>w.path),[...leadEditPaths('qa1'),...leadEditPaths('qa2')]);
});

async function contactButton(p,id='qa1'){return p.element(`[data-contact-id="${id}"]`);}
async function waitContactRecorded(p,id,today){
 await p.driver.wait(()=>p.driver.executeScript('return window.__qaDb.leads[arguments[0]].data===arguments[1]',id,today),10000);
 await p.driver.wait(async()=>!(await (await contactButton(p,id)).isEnabled()),10000);
}

scenario('registrar contato hoje preserva agenda e dados e impede repeticao durante envio',async p=>{
 await login(p);const [,today,future]=await contactDates(p);await schedule(p,'qa1',future);
 await p.select('#order-leads','proximo');
 const before=await crmState(p),writes=await crmWrites(p),batches=await p.driver.executeScript('return window.__qaAtomicUpdates.length');
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');
 await (await contactButton(p)).click();await p.alert(/próximo agendamento será mantido/);
 await p.waitText('[data-contact-id="qa1"]','Registrando...');
 assert.equal(await (await contactButton(p)).isEnabled(),false);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await (await contactButton(p)).click();
 assert.deepEqual(await crmWrites(p),writes,'botão bloqueado não pode iniciar uma segunda gravação');
 await p.driver.executeScript('window.__qaReleaseLeadWrite()');
 await waitContactRecorded(p,'qa1',today);
 const saved=await crmState(p),expected={...before.leads.qa1,data:today,updatedAt:saved.leads.qa1.updatedAt};
 assert.deepEqual(saved.leads.qa1,expected);assert.deepEqual(saved.leads.qa2,before.leads.qa2);
 assert.equal(saved.leads.qa1.proximoContato,future);
 assert.ok(saved.leads.qa1.updatedAt>=before.leads.qa1.updatedAt);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 const button=await contactButton(p);
 const displayed=await p.driver.executeScript('const row=arguments[0].closest("tr");return {date:row.querySelector(".last-contact").textContent,idle:row.querySelector(".days-idle").textContent}',button);
 assert.equal(displayed.date,today.slice(8,10)+'/'+today.slice(5,7));assert.equal(displayed.idle,'0d');
 const activity=Object.values(saved.activity);
 assert.equal(activity.length,Object.values(before.activity).length+1);
 assert.match(activity.at(-1).action,/registrou contato realizado hoje.*Ana QA/);
 assert.equal(activity.at(-1).who,'Pessoa QA');
 const newWrites=(await crmWrites(p)).slice(writes.length);
 assert.deepEqual(newWrites.filter(w=>w.path.startsWith('leads/')).map(w=>w.path),['leads/qa1/data','leads/qa1/updatedAt']);
 assert.equal(await p.driver.executeScript('return window.__qaAtomicUpdates.length'),batches+1,'contato e atividade acrescentam uma única atualização multipath');
});

scenario('cancelar contato preserva lead e confirmar nao inventa proximo agendamento',async p=>{
 await login(p);const [,today]=await contactDates(p),before=await crmState(p);
 await (await contactButton(p)).click();
 const dialog=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await dialog.getText(),/foi realizado hoje/);await dialog.dismiss();
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),[]);
 assert.equal(await (await contactButton(p)).isEnabled(),true);
 await (await contactButton(p)).click();await p.alert(/foi realizado hoje/);await waitContactRecorded(p,'qa1',today);
 const saved=await crmState(p);
 assert.equal(Object.hasOwn(saved.leads.qa1,'proximoContato'),false);
 assert.deepEqual(saved.leads.qa1,{...before.leads.qa1,data:today,updatedAt:saved.leads.qa1.updatedAt});
 assert.deepEqual(saved.leads.qa2,before.leads.qa2);
 assert.equal(Object.values(saved.activity).length,1);
 assert.equal(await (await contactButton(p)).isEnabled(),false);
});

scenario('falha ao registrar contato preserva dados e libera uma nova tentativa',async p=>{
 await login(p);const [,today]=await contactDates(p),before=await crmState(p);
 await p.driver.executeScript('window.__qaFailNextLeadWrite=true');
 await (await contactButton(p)).click();await p.alert(/foi realizado hoje/);
 await p.alert(/Não foi possível registrar o contato/);
 await p.driver.wait(async()=>(await contactButton(p)).isEnabled(),10000);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),[]);
 await (await contactButton(p)).click();await p.alert(/foi realizado hoje/);await waitContactRecorded(p,'qa1',today);
 const saved=await crmState(p);assert.equal(saved.leads.qa1.data,today);
 assert.deepEqual(saved.leads.qa2,before.leads.qa2);assert.equal(Object.values(saved.activity).length,1);
 assert.deepEqual((await crmWrites(p)).filter(w=>w.path.startsWith('leads/')).map(w=>w.path),['leads/qa1/data','leads/qa1/updatedAt']);
});

scenario('falha na atividade rejeita o contato inteiro e permite tentar novamente',async p=>{
 await login(p);const [,today]=await contactDates(p),before=await crmState(p);
 await p.driver.executeScript('window.__qaFailNextActivityWrite=true');
 await (await contactButton(p)).click();await p.alert(/foi realizado hoje/);
 await p.alert(/Não foi possível registrar o contato/);
 await p.driver.wait(async()=>(await contactButton(p)).isEnabled(),10000);
 assert.deepEqual(await crmState(p),before,'rejeição da atividade deve preservar também a data do contato');
 assert.deepEqual(await crmWrites(p),[]);
 assert.deepEqual(await p.driver.executeScript('return window.__qaAtomicUpdates'),[]);
 await (await contactButton(p)).click();await p.alert(/foi realizado hoje/);await waitContactRecorded(p,'qa1',today);
 const saved=await crmState(p),updates=await p.driver.executeScript('return window.__qaAtomicUpdates');
 assert.equal(updates.length,1);assert.equal(updates[0]['leads/qa1/data'],today);
 assert.equal(updates[0]['leads/qa1/updatedAt'],saved.leads.qa1.updatedAt);
 const activityPath=Object.keys(updates[0]).find(path=>path.startsWith('activity/'));
 assert.ok(activityPath);assert.equal(Object.keys(updates[0]).length,3);
 assert.deepEqual(updates[0][activityPath],saved.activity[activityPath.slice('activity/'.length)]);
 assert.equal(Object.values(saved.activity).length,1);
 assert.deepEqual(saved.leads.qa1,{...before.leads.qa1,data:today,updatedAt:saved.leads.qa1.updatedAt});
 assert.deepEqual(saved.leads.qa2,before.leads.qa2);
});

async function completionButton(p){return p.element('[data-complete-schedule-id="qa1"]');}
async function recordDueContact(p,date){
 await schedule(p,'qa1',date);
 await (await contactButton(p)).click();await p.alert(/foi realizado hoje/);
 const [,today]=await contactDates(p);await waitContactRecorded(p,'qa1',today);
}
async function waitScheduleCompleted(p){
 await p.driver.wait(()=>p.driver.executeScript('return window.__qaDb.leads.qa1.proximoContato===""'),10000);
 await p.driver.wait(()=>p.driver.executeScript('return !document.querySelector("[data-complete-schedule-id=qa1]")'),10000);
}
scenario('concluir agendamento vencido exige confirmacao e preserva contato e outros leads',async p=>{
 await login(p);const [past,today]=await contactDates(p);await recordDueContact(p,past);
 const before=await crmState(p),writes=await crmWrites(p),batches=await p.driver.executeScript('return window.__qaAtomicUpdates.length');
 await (await completionButton(p)).click();
 const cancel=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await cancel.getText(),/data de próximo contato será removida/);await cancel.dismiss();
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');
 await (await completionButton(p)).click();await p.alert(/contato realizado hoje será preservado/);
 await p.waitText('[data-complete-schedule-id="qa1"]','Concluindo...');
 assert.equal(await (await completionButton(p)).isEnabled(),false);
 await (await completionButton(p)).click();assert.deepEqual(await crmWrites(p),writes);
 await p.driver.executeScript('window.__qaReleaseLeadWrite()');await waitScheduleCompleted(p);
 const saved=await crmState(p);
 assert.deepEqual(saved.leads.qa1,{...before.leads.qa1,proximoContato:'',updatedAt:saved.leads.qa1.updatedAt});
 assert.equal(saved.leads.qa1.data,today);assert.deepEqual(saved.leads.qa2,before.leads.qa2);
 assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);
 assert.match(Object.values(saved.activity).at(-1).action,/concluiu o agendamento.*Ana QA/);
 const updates=await p.driver.executeScript('return window.__qaAtomicUpdates');
 assert.equal(updates.length,batches+1);
 assert.deepEqual(Object.keys(updates.at(-1)).sort(),['leads/qa1/proximoContato','leads/qa1/updatedAt',Object.keys(updates.at(-1)).find(k=>k.startsWith('activity/'))].sort());
 assert.equal((await contactCell(p,'qa1')).trim(),'—');
 await p.select('#filter-agenda','sem');await p.waitText('#tbody','Ana QA');
});
scenario('falhas de lead ou atividade preservam agenda e permitem concluir novamente',async p=>{
 await login(p);const [past]=await contactDates(p);await recordDueContact(p,past);
 const before=await crmState(p),writes=await crmWrites(p),batches=await p.driver.executeScript('return window.__qaAtomicUpdates.length');
 for(const hook of ['__qaFailNextLeadWrite','__qaFailNextActivityWrite']){
  await p.driver.executeScript('window[arguments[0]]=true',hook);
  await (await completionButton(p)).click();await p.alert(/data de próximo contato será removida/);
  await p.alert(/Não foi possível concluir o agendamento/);
  await p.driver.wait(async()=>(await completionButton(p)).isEnabled(),10000);
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
  assert.equal(await p.driver.executeScript('return window.__qaAtomicUpdates.length'),batches);
 }
 await (await completionButton(p)).click();await p.alert(/data de próximo contato será removida/);await waitScheduleCompleted(p);
 assert.deepEqual((await crmState(p)).leads.qa2,before.leads.qa2);
});
scenario('conclusao aparece somente com contato hoje e agenda de hoje ou atrasada',async p=>{
 await login(p);const [past,today,future]=await contactDates(p);
 const absent=()=>p.driver.executeScript('return document.querySelectorAll("[data-complete-schedule-id]").length===0');
 assert.equal(await absent(),true);
 await schedule(p,'qa1',past);assert.equal(await absent(),true,'agenda vencida sem contato hoje não pode ser concluída');
 await schedule(p,'qa1',future);await (await contactButton(p)).click();await p.alert(/foi realizado hoje/);await waitContactRecorded(p,'qa1',today);
 assert.equal(await absent(),true,'agenda futura deve ser preservada');
 await schedule(p,'qa1',today);assert.equal(await (await completionButton(p)).isEnabled(),true);
 await (await completionButton(p)).click();await p.alert(/data de próximo contato será removida/);await waitScheduleCompleted(p);
 assert.equal(await absent(),true);assert.equal((await crmState(p)).leads.qa1.data,today);
});

scenario('textos com marcacao permanecem literais na tabela funil filtro e atividade',async p=>{
 await login(p);const original=await crmState(p);
 const name='<span id="qa-name-mark">Ana & QA</span>',notes='<em id="qa-note-mark">Retorno & QA</em>';
 const interest='<img id="qa-interest-mark" src="qa-invalid">',segment='Linha "QA" <Especial> & Resina';
 const instagram='@qa" data-qa-mark="unexpected';
 await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.fill('#f-nome',name);await p.fill('#f-notas',notes);await p.fill('#f-interesse',interest);await p.fill('#f-ig',instagram);
 // A legacy segment is prepared as a selectable value in the real editor, not as rendered HTML.
 await p.driver.executeScript('document.getElementById("f-seg").add(new Option(arguments[0],arguments[0],false,true))',segment);
 await saveModal(p);
 const saved=await crmState(p),writes=await crmWrites(p);
 assert.equal(saved.leads.qa1.nome,name);assert.equal(saved.leads.qa1.notas,notes);
 assert.equal(saved.leads.qa1.seg,segment);assert.equal(saved.leads.qa1.interesse,interest);
 assert.deepEqual(saved.leads.qa2,original.leads.qa2);
 assert.match(await p.text('#tbody'),new RegExp('Ana & QA'));
 const edit=await p.element('button[onclick="openModal(\'qa1\')"]');
 const row=await p.driver.executeScript('return arguments[0].closest("tr").textContent',edit);
 assert.ok(row.includes(name));assert.ok(row.includes(interest));assert.ok(row.includes(segment));assert.ok(row.includes(instagram));
 const clean=()=>p.driver.executeScript('return document.querySelectorAll("#qa-name-mark,#qa-note-mark,#qa-interest-mark,[data-qa-mark]").length===0');
 assert.equal(await clean(),true,'campos não podem criar elementos ou atributos');
 await p.select('#filter-seg',segment);assert.equal(await (await p.element('#filter-seg')).getAttribute('value'),segment);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 assert.equal(await p.text('.kcard-name'),name);assert.equal(await p.text('.kcard-nota'),notes);
 assert.equal(await clean(),true);
 await p.click('button[onclick="switchTab(\'atividade\')"]');
 assert.equal(await p.text('#activity-list strong'),name);assert.equal(await clean(),true);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-nome')).getAttribute('value'),name);
 assert.equal(await (await p.element('#f-notas')).getAttribute('value'),notes);
 assert.equal(await (await p.element('#f-seg')).getAttribute('value'),segment);
 await p.click('button[onclick="closeModal()"]');
 assert.deepEqual(await crmState(p),saved);assert.deepEqual(await crmWrites(p),writes,'consultar não regrava valores escapados');
});

scenario('atividade legada conserva negrito sem inserir outros elementos ou atributos',async p=>{
 await login(p);
 const who='<span id="qa-who-mark">Pessoa & QA</span>';
 const action='editou <strong data-qa-unsafe="yes">Nome &amp; QA</strong> <span id="qa-legacy-mark">literal</span>';
 await p.driver.executeScript('firebase.database().ref("activity").push({who:arguments[0],action:arguments[1],ts:Date.now()})',who,action);
 const before=await crmState(p),writes=await crmWrites(p);
 await p.click('button[onclick="switchTab(\'atividade\')"]');
 assert.equal(await p.text('.activity-who'),who);assert.equal(await p.text('#activity-list strong'),'Nome & QA');
 assert.ok((await p.text('#activity-list')).includes('<span id="qa-legacy-mark">literal</span>'));
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#qa-who-mark,#qa-legacy-mark,[data-qa-unsafe]").length'),0);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
});

scenario('cadastro rejeitado preserva rascunho e repetir durante envio nao duplica lead',async p=>{
 await login(p);const before=await crmState(p);
 await p.click('button[onclick="openModal()"]');await p.fill('#f-nome','Cadastro atômico QA');await p.fill('#f-ig','@atomic.qa');
 await p.driver.executeScript('window.__qaFailNextActivityWrite=true');
 await p.click('#save-lead-btn');await p.alert(/Não foi possível salvar o lead/);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),[]);
 assert.equal(await (await p.element('#f-nome')).getAttribute('value'),'Cadastro atômico QA');
 assert.equal(await (await p.element('#save-lead-btn')).isEnabled(),true);
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');
 await p.click('#save-lead-btn');await p.waitText('#save-lead-btn','Salvando...');
 assert.equal(await (await p.element('#f-nome')).isEnabled(),false);
 assert.equal(await (await p.element('#save-lead-btn')).isEnabled(),false);
 await p.click('#save-lead-btn');await p.click('#modal-overlay button[onclick="closeModal()"]');
 assert.equal(await p.driver.executeScript('return document.getElementById("modal-overlay").classList.contains("open")'),true);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),[]);
 await p.driver.executeScript('window.__qaReleaseLeadWrite()');
 await p.driver.wait(()=>p.driver.executeScript('return !document.getElementById("modal-overlay").classList.contains("open")'),10000);
 const saved=await crmState(p),created=Object.entries(saved.leads).filter(([id])=>!Object.hasOwn(before.leads,id));
 assert.equal(created.length,1);assert.equal(created[0][1].nome,'Cadastro atômico QA');
 assert.deepEqual(saved.leads.qa1,before.leads.qa1);assert.deepEqual(saved.leads.qa2,before.leads.qa2);
 assert.equal(Object.keys(saved.activity).length,1);
 const updates=await p.driver.executeScript('return window.__qaAtomicUpdates');assert.equal(updates.length,1);
 assert.deepEqual(Object.keys(updates[0]).sort(),[`leads/${created[0][0]}`,`activity/${Object.keys(saved.activity)[0]}`].sort());
});
scenario('editar com falha de lead ou atividade conserva rascunho e campos desconhecidos',async p=>{
 await login(p);
 await p.driver.executeScript('firebase.database().ref("leads/qa1").update({campoLegado:"Preservar QA",createdAt:123})');
 const before=await crmState(p),writes=await crmWrites(p),batches=await p.driver.executeScript('return window.__qaAtomicUpdates.length');
 await p.click('button[onclick="openModal(\'qa1\')"]');await p.fill('#f-nome','Edição atômica QA');await p.fill('#f-notas','Rascunho preservado QA');
 for(const hook of ['__qaFailNextLeadWrite','__qaFailNextActivityWrite']){
  await p.driver.executeScript('window[arguments[0]]=true',hook);await p.click('#save-lead-btn');await p.alert(/Não foi possível salvar o lead/);
  assert.equal(await (await p.element('#save-lead-btn')).isEnabled(),true);
  assert.equal(await (await p.element('#f-nome')).getAttribute('value'),'Edição atômica QA');
  assert.equal(await (await p.element('#f-notas')).getAttribute('value'),'Rascunho preservado QA');
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 }
 await saveModal(p);const saved=await crmState(p);
 assert.equal(saved.leads.qa1.nome,'Edição atômica QA');assert.equal(saved.leads.qa1.notas,'Rascunho preservado QA');
 assert.equal(saved.leads.qa1.campoLegado,'Preservar QA');assert.equal(saved.leads.qa1.createdAt,123);
 assert.deepEqual(saved.leads.qa2,before.leads.qa2);assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);
 const updates=await p.driver.executeScript('return window.__qaAtomicUpdates');assert.equal(updates.length,batches+1);
 const keys=Object.keys(updates.at(-1));
 assert.deepEqual(keys.filter(k=>k.startsWith('leads/')).sort(),leadEditPaths('qa1').sort());
 assert.equal(keys.filter(k=>k.startsWith('activity/')).length,1);assert.equal(keys.length,12);
});

scenario('exclusao rejeitada por lead ou atividade preserva registros e permite tentar novamente',async p=>{
 await login(p);const before=await crmState(p),writes=await crmWrites(p);
 for(const hook of ['__qaFailNextLeadWrite','__qaFailNextActivityWrite']){
  await p.driver.executeScript('window[arguments[0]]=true',hook);
  await p.click('[data-delete-id="qa1"]');await p.alert(/Remover/);await p.alert(/Não foi possível remover o lead/);
  await p.driver.wait(async()=>(await p.element('[data-delete-id="qa1"]')).isEnabled(),10000);
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
  assert.equal(await p.driver.executeScript('return window.__qaAtomicUpdates.length'),0);
 }
 await p.click('[data-delete-id="qa1"]');await p.alert(/Remover/);
 await p.driver.wait(()=>p.driver.executeScript('return !Object.hasOwn(window.__qaDb.leads,"qa1")'),10000);
 const saved=await crmState(p);assert.deepEqual(saved.leads,{qa2:before.leads.qa2});
 assert.equal(Object.keys(saved.activity).length,1);assert.match(Object.values(saved.activity)[0].action,/removeu.*Ana QA/);
});
scenario('exclusao em espera bloqueia repeticao e edicao e grava remocao com atividade juntas',async p=>{
 await login(p);const [past]=await contactDates(p);await recordDueContact(p,past);
 const before=await crmState(p),writes=await crmWrites(p),batches=await p.driver.executeScript('return window.__qaAtomicUpdates.length');
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');
 await p.click('[data-delete-id="qa1"]');await p.alert(/Remover/);await p.waitText('[data-delete-id="qa1"]','Removendo...');
 for(const selector of ['[data-delete-id="qa1"]','button[onclick="openModal(\'qa1\')"]','[data-contact-id="qa1"]','[data-complete-schedule-id="qa1"]'])
  assert.equal(await (await p.element(selector)).isEnabled(),false);
 await p.click('[data-delete-id="qa1"]');assert.deepEqual(await crmWrites(p),writes);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 await p.click('.kcard');
 assert.equal(await p.driver.executeScript('return document.getElementById("modal-overlay").classList.contains("open")'),false);
 assert.deepEqual(await crmState(p),before);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 await p.driver.executeScript('window.__qaReleaseLeadWrite()');
 await p.driver.wait(()=>p.driver.executeScript('return !Object.hasOwn(window.__qaDb.leads,"qa1")'),10000);
 const saved=await crmState(p);assert.deepEqual(saved.leads,{qa2:before.leads.qa2});
 for(const [id,activity] of Object.entries(before.activity))assert.deepEqual(saved.activity[id],activity);
 assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);
 const updates=await p.driver.executeScript('return window.__qaAtomicUpdates');assert.equal(updates.length,batches+1);
 const last=updates.at(-1),keys=Object.keys(last).sort();
 assert.equal(last['leads/qa1'],null);assert.equal(keys.length,2);
 assert.equal(keys.filter(k=>k.startsWith('activity/')).length,1);
 assert.match(Object.values(saved.activity).at(-1).action,/removeu.*Ana QA/);
});

async function fixedCalendar(p,timezone,instant){
 // Relógio/fuso do navegador controlados somente neste cenário, antes de carregar a aplicação.
 await p.driver.sendDevToolsCommand('Emulation.setTimezoneOverride',{timezoneId:timezone});
 await p.driver.sendDevToolsCommand('Page.addScriptToEvaluateOnNewDocument',{source:`{
  const NativeDate=Date,instant=${Date.parse(instant)};
  class FixedDate extends NativeDate {
   constructor(...args){super(...(args.length?args:[instant]));}
   static now(){return instant;}
  }
  window.Date=FixedDate;
 }`});
}
async function idleFor(p,id){
 return p.driver.executeScript(`const row=document.querySelector('[data-contact-id="'+arguments[0]+'"]').closest('tr');
 return {text:row.querySelector('.days-idle').textContent,cls:row.querySelector('.days-idle span').className};`,id);
}
scenario('noite em Sao Paulo usa hoje local no novo lead e mostra zero dias parado',async p=>{
 await fixedCalendar(p,'America/Sao_Paulo','2026-11-30T01:30:00Z');await login(p);const before=await crmState(p);
 await p.click('button[onclick="openModal()"]');
 assert.equal(await (await p.element('#f-data')).getAttribute('value'),'2026-11-29');
 await p.fill('#f-nome','Noite QA');await p.fill('#f-ig','@noite.qa');
 await p.click('button[onclick="saveLead()"]');await p.waitText('#tbody','Noite QA');
 const saved=await crmState(p),id=Object.keys(saved.leads).find(id=>saved.leads[id].nome==='Noite QA');
 assert.ok(id);assert.equal(saved.leads[id].data,'2026-11-29');
 assert.deepEqual(await idleFor(p,id),{text:'0d',cls:'days-badge days-ok'});
 assert.equal(await (await p.element(`[data-contact-id="${id}"]`)).isEnabled(),false);
 assert.deepEqual(saved.leads.qa1,before.leads.qa1);assert.deepEqual(saved.leads.qa2,before.leads.qa2);
 assert.equal(Object.values(saved.activity).length,1);
});
scenario('virada do dia em UTC mais 14 conta ontem como um dia e mantem agenda de hoje',async p=>{
 await fixedCalendar(p,'Pacific/Kiritimati','2026-11-29T10:30:00Z');await login(p);const original=await crmState(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.driver.executeScript(`document.getElementById('f-data').value='2026-11-29';document.getElementById('f-proximo').value='2026-11-30';`);
 await p.click('button[onclick="saveLead()"]');
 await p.driver.wait(()=>p.driver.executeScript("return !document.getElementById('modal-overlay').classList.contains('open')"),10000);
 assert.deepEqual(await idleFor(p,'qa1'),{text:'1d',cls:'days-badge days-ok'});
 const saved=await crmState(p),writes=await crmWrites(p);
 assert.equal(saved.leads.qa1.data,'2026-11-29');assert.equal(saved.leads.qa1.proximoContato,'2026-11-30');
 assert.deepEqual(saved.leads.qa2,original.leads.qa2);
 await p.select('#filter-agenda','pendente');await p.waitText('#tbody','Hoje · 30/11/2026');
 assert.deepEqual(await crmState(p),saved);assert.deepEqual(await crmWrites(p),writes,'consultar nao regrava datas');
});
scenario('dia de horario de verao mantem sete dias no alerta e preserva data ao editar',async p=>{
 await fixedCalendar(p,'America/New_York','2026-03-09T03:30:00Z');await login(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-data')).getAttribute('value'),'2026-01-01','edicao preserva data existente');
 await p.driver.executeScript("document.getElementById('f-data').value='2026-03-01'");
 await p.click('button[onclick="saveLead()"]');
 await p.driver.wait(()=>p.driver.executeScript("return !document.getElementById('modal-overlay').classList.contains('open')"),10000);
 assert.deepEqual(await idleFor(p,'qa1'),{text:'7d',cls:'days-badge days-warn'});
 const before=await crmState(p),writes=await crmWrites(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-data')).getAttribute('value'),'2026-03-01');
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
});

async function ownerFixture(p){
 await fixedCalendar(p,'America/Sao_Paulo','2026-11-30T15:00:00Z');await login(p,'/?qaOwners=mixed');
}
scenario('responsavel combina agenda busca status segmento e ordenacao sem gravar',async p=>{
 await ownerFixture(p);const before=await crmState(p),writes=await crmWrites(p);
 await p.select('#filter-owner','owner:Ana Equipe QA');assert.deepEqual(await listedIds(p),['qa3','qa1']);
 await p.select('#order-leads','proximo');assert.deepEqual(await listedIds(p),['qa1','qa3']);
 await p.select('#filter-agenda','pendente');await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');
 assert.deepEqual(await listedIds(p),['qa1','qa3']);
 await p.fill('#search','Carla');assert.deepEqual(await listedIds(p),['qa3']);
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await p.fill('#search','');await p.select('#filter-status','');await p.select('#filter-seg','');await p.select('#filter-agenda','');await p.select('#filter-owner','');await p.select('#order-leads','updated');
 assert.deepEqual(await listedIds(p),['qa7','qa6','qa5','qa4','qa3','qa1','qa2']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
});
scenario('filtro distingue leads sem responsavel de nomes literais e mantem selecao entre telas',async p=>{
 await ownerFixture(p);const before=await crmState(p),writes=await crmWrites(p);
 await p.select('#filter-owner','none');assert.deepEqual(await listedIds(p),['qa7','qa4']);
 await p.select('#filter-owner','owner:Sem responsável');assert.deepEqual(await listedIds(p),['qa6']);
 const owner='<span id="qa-owner-mark">Equipe & "QA"</span>';
 await p.select('#filter-owner','owner:'+owner);assert.deepEqual(await listedIds(p),['qa5']);await p.waitText('#tbody',owner);
 const optionText=await p.driver.executeScript('return [...document.getElementById("filter-owner").options].find(o=>o.value===arguments[0]).textContent','owner:'+owner);
 assert.equal(optionText,'Responsável: '+owner);assert.equal(await p.driver.executeScript('return document.getElementById("qa-owner-mark")'),null);
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.element('#kanban');
 await p.click('button[onclick="switchTab(\'leads\')"]');assert.deepEqual(await listedIds(p),['qa5']);
 assert.equal(await (await p.element('#filter-owner')).getAttribute('value'),'owner:'+owner);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
});
scenario('opcoes de responsavel acompanham snapshot preservam selecao valida e liberam filtro obsoleto',async p=>{
 await ownerFixture(p);await p.select('#filter-owner','owner:Ana Equipe QA');
 // Evento de dados do adaptador isolado; não é cliente concorrente ou Firebase real.
 await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa3/owner':'Nova Equipe QA'}).then(()=>done(),e=>done(String(e)));`);
 assert.equal(await (await p.element('#filter-owner')).getAttribute('value'),'owner:Ana Equipe QA');assert.deepEqual(await listedIds(p),['qa1']);
 assert.equal(await p.driver.executeScript('return [...document.getElementById("filter-owner").options].filter(o=>o.value==="owner:Nova Equipe QA").length'),1);
 await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa1/owner':null}).then(()=>done(),e=>done(String(e)));`);
 assert.equal(await (await p.element('#filter-owner')).getAttribute('value'),'');
 assert.equal(await p.driver.executeScript('return [...document.getElementById("filter-owner").options].some(o=>o.value==="owner:Ana Equipe QA")'),false);
 const before=await crmState(p),writes=await crmWrites(p);await p.select('#filter-owner','none');assert.deepEqual(await listedIds(p),['qa7','qa4','qa1']);
 await p.select('#filter-owner','owner:Nova Equipe QA');assert.deepEqual(await listedIds(p),['qa3']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
});

async function saveEditorAndWait(p){
 await p.click('#save-lead-btn');
 await p.driver.wait(()=>p.driver.executeScript('return !document.getElementById("modal-overlay").classList.contains("open")'),10000);
}
const atomicBatches=p=>p.driver.executeScript('return structuredClone(window.__qaAtomicUpdates)');
scenario('edicao conserva responsavel e fila enquanto novo lead recebe autor conectado',async p=>{
 await ownerFixture(p);await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#order-leads','proximo');
 const before=await crmState(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');await p.fill('#f-nome','Ana Revisada QA');await p.fill('#f-cidade','Cidade Revisada QA');await p.fill('#f-notas','Acompanhamento preservado QA');
 await saveEditorAndWait(p);const edited=await crmState(p);
 assert.equal(edited.leads.qa1.owner,before.leads.qa1.owner);assert.equal(edited.leads.qa1.proximoContato,before.leads.qa1.proximoContato);
 assert.equal(edited.leads.qa1.cidade,'Cidade Revisada QA');assert.equal(edited.leads.qa1.notas,'Acompanhamento preservado QA');
 for(const [id,l] of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(edited.leads[id],l);
 assert.equal(await (await p.element('#filter-owner')).getAttribute('value'),'owner:Ana Equipe QA');assert.deepEqual(await listedIds(p),['qa1','qa3']);
 const batch=(await atomicBatches(p)).at(-1);assert.equal(Object.hasOwn(batch,'leads/qa1/owner'),false);
 assert.deepEqual(Object.keys(batch).filter(k=>k.startsWith('leads/')).sort(),leadEditPaths('qa1').sort());
 assert.equal(Object.values(edited.activity).at(-1).who,'Pessoa QA');assert.match(Object.values(edited.activity).at(-1).action,/editou.*Ana Revisada QA/);
 await p.click('button[onclick="openModal()"]');await p.fill('#f-nome','Novo Responsável QA');await p.fill('#f-ig','@novo.responsavel.qa');await saveEditorAndWait(p);
 const saved=await crmState(p),id=Object.keys(saved.leads).find(id=>saved.leads[id].nome==='Novo Responsável QA');assert.ok(id);
 assert.equal(saved.leads[id].owner,'Pessoa QA');assert.equal(saved.leads[id].createdAt,saved.leads[id].updatedAt);
 for(const [oldId,l] of Object.entries(edited.leads))assert.deepEqual(saved.leads[oldId],l);
 assert.equal(Object.keys(saved.leads).length,Object.keys(before.leads).length+1);assert.equal(Object.keys(saved.activity).length,2);
 assert.equal(Object.values(saved.activity).at(-1).who,'Pessoa QA');assert.deepEqual(await listedIds(p),['qa1','qa3']);
 await p.select('#filter-owner','owner:Pessoa QA');assert.deepEqual(await listedIds(p),[id]);
});
scenario('editar lead sem responsavel vazio ou literal preserva campo original sem atribuir autor',async p=>{
 await ownerFixture(p);
 for(const id of ['qa4','qa7','qa5']){
  await p.select('#filter-owner','');const before=await crmState(p);
  await p.click('button[onclick="openModal(\''+id+'\')"]');await p.fill('#f-cidade','Cidade '+id+' QA');await saveEditorAndWait(p);
  const saved=await crmState(p),original=before.leads[id];
  assert.equal(Object.hasOwn(saved.leads[id],'owner'),Object.hasOwn(original,'owner'));assert.equal(saved.leads[id].owner,original.owner);
  assert.equal(saved.leads[id].cidade,'Cidade '+id+' QA');assert.equal(Object.hasOwn((await atomicBatches(p)).at(-1),'leads/'+id+'/owner'),false);
  for(const [other,l] of Object.entries(before.leads))if(other!==id)assert.deepEqual(saved.leads[other],l);
  assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);assert.equal(Object.values(saved.activity).at(-1).who,'Pessoa QA');
 }
 await p.select('#filter-owner','none');assert.deepEqual((await listedIds(p)).sort(),['qa4','qa7']);
 const owner='<span id="qa-owner-mark">Equipe & "QA"</span>';await p.select('#filter-owner','owner:'+owner);assert.deepEqual(await listedIds(p),['qa5']);
 await p.waitText('#tbody',owner);assert.equal(await p.driver.executeScript('return document.getElementById("qa-owner-mark")'),null);
});
scenario('falha e retry da edicao nao sobrescrevem responsavel atualizado durante espera',async p=>{
 await ownerFixture(p);const before=await crmState(p);
 await p.click('button[onclick="openModal(\'qa2\')"]');await p.fill('#f-cidade','Cidade Retry QA');await p.fill('#f-notas','Nota mantida QA');
 await p.driver.executeScript('window.__qaFailNextActivityWrite=true');await p.click('#save-lead-btn');await p.alert(/Não foi possível salvar o lead/);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await atomicBatches(p),[]);assert.deepEqual(await crmWrites(p),[]);
 assert.equal(await (await p.element('#f-cidade')).getAttribute('value'),'Cidade Retry QA');assert.equal(await (await p.element('#f-notas')).getAttribute('value'),'Nota mantida QA');
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');await p.click('#save-lead-btn');await p.waitText('#save-lead-btn','Salvando...');
 await p.driver.wait(()=>p.driver.executeScript('return typeof window.__qaReleaseLeadWrite==="function"'),10000);
 assert.equal(await (await p.element('#save-lead-btn')).isEnabled(),false);
 // Evento isolado do adaptador durante o lote retido; não comprova concorrência Firebase real.
 await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa2/owner':'Equipe Atualizada QA'}).then(()=>done(),e=>done(String(e)));`);
 assert.equal((await crmState(p)).leads.qa2.owner,'Equipe Atualizada QA');
 await p.driver.executeScript('window.__qaReleaseLeadWrite()');await p.driver.wait(()=>p.driver.executeScript('return !document.getElementById("modal-overlay").classList.contains("open")'),10000);
 const saved=await crmState(p);assert.equal(saved.leads.qa2.owner,'Equipe Atualizada QA');assert.equal(saved.leads.qa2.cidade,'Cidade Retry QA');assert.equal(saved.leads.qa2.notas,'Nota mantida QA');
 assert.equal(saved.leads.qa2.proximoContato,before.leads.qa2.proximoContato);for(const [id,l] of Object.entries(before.leads))if(id!=='qa2')assert.deepEqual(saved.leads[id],l);
 const batches=await atomicBatches(p);assert.equal(batches.length,2);assert.equal(Object.hasOwn(batches.at(-1),'leads/qa2/owner'),false);
 assert.deepEqual(Object.keys(batches.at(-1)).filter(k=>k.startsWith('leads/')).sort(),leadEditPaths('qa2').sort());
 assert.equal(Object.keys(saved.activity).length,1);assert.equal(Object.values(saved.activity)[0].who,'Pessoa QA');
});

scenario('filtro oferece em fechamento e acompanha transicao sem confundir fechado',async p=>{
 await login(p);
 const statuses=await p.driver.executeScript('return [...document.getElementById("filter-status").options].map(o=>o.value)');
 assert.deepEqual(statuses,['','Prospect','Primeiro contato','Em contato','Catálogo enviado','Em fechamento','Fechado','Perdido']);
 await p.click('button[onclick="openModal(\'qa1\')"]');await p.select('#f-status','Em fechamento');await saveEditorAndWait(p);
 const before=await crmState(p),writes=await crmWrites(p);
 assert.equal(before.leads.qa1.status,'Em fechamento');assert.equal(before.leads.qa2.status,'Fechado');
 await p.select('#filter-status','Em fechamento');assert.deepEqual(await listedIds(p),['qa1']);
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),['qa2']);
 await p.select('#filter-status','Perdido');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await p.select('#filter-status','');assert.deepEqual(await listedIds(p),['qa1','qa2']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await p.click('button[onclick="openModal(\'qa1\')"]');await p.select('#f-status','Fechado');await saveEditorAndWait(p);
 const saved=await crmState(p),savedWrites=await crmWrites(p);assert.equal(saved.leads.qa1.status,'Fechado');
 await p.select('#filter-status','Em fechamento');assert.deepEqual(await listedIds(p),[]);
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),['qa1','qa2']);
 assert.deepEqual(await crmState(p),saved);assert.deepEqual(await crmWrites(p),savedWrites);
});
scenario('em fechamento combina fila responsavel segmento e busca sem alterar dados',async p=>{
 await ownerFixture(p);
 for(const id of ['qa1','qa3']){
  await p.click('button[onclick="openModal(\''+id+'\')"]');await p.select('#f-status','Em fechamento');await saveEditorAndWait(p);
 }
 const before=await crmState(p),writes=await crmWrites(p);
 await p.select('#filter-status','Em fechamento');await p.select('#filter-owner','owner:Ana Equipe QA');
 await p.select('#filter-seg','Artesanato/Ateliê');await p.select('#filter-agenda','pendente');await p.select('#order-leads','proximo');
 assert.deepEqual(await listedIds(p),['qa1','qa3']);
 await p.fill('#search','Carla');assert.deepEqual(await listedIds(p),['qa3']);
 await p.select('#filter-agenda','futuro');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await p.select('#filter-agenda','pendente');assert.deepEqual(await listedIds(p),['qa3']);
 await p.select('#filter-owner','owner:Bruno Equipe QA');assert.deepEqual(await listedIds(p),[]);
 await p.select('#filter-owner','owner:Ana Equipe QA');assert.deepEqual(await listedIds(p),['qa3']);
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.element('#kanban');
 await p.waitText('#kanban','Em fechamento');
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-status')).getAttribute('value'),'Em fechamento');
 assert.deepEqual(await listedIds(p),['qa3']);assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
});

for(const [label,value] of [['ausente',null],['vazia','']])scenario('editar lead com data '+label+' nao registra contato implicitamente',async p=>{
 await ownerFixture(p);
 // Estado legado fictício no adaptador existente, sem cliente ou banco externo.
 await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/data':arguments[0],'leads/qa1/wa':'5551999990000','leads/qa1/cidade':'Cidade QA',
  'leads/qa1/interesse':'Resina QA','leads/qa1/notas':'Nota QA','leads/qa1/createdAt':10,
  'leads/qa1/qaMetadata':{origem:'legado ficticio'}
 }).then(()=>done(),e=>done(String(e)));`,value);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 const row=()=>p.driver.executeScript('const row=document.querySelector("[data-contact-id=qa1]").closest("tr");return {last:row.querySelector(".last-contact").textContent,idle:row.querySelector(".days-idle").textContent}');
 assert.deepEqual(await row(),{last:'—',idle:'—'});
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-data')).getAttribute('value'),'');
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.element('#kanban');
 await p.click('.kcard[onclick="openModal(\'qa1\')"]');assert.equal(await (await p.element('#f-data')).getAttribute('value'),'');
 await p.fill('#f-cidade','Cidade Editada QA');
 if(value===''){
  await p.driver.executeScript('window.__qaFailNextActivityWrite=true');await p.click('#save-lead-btn');await p.alert(/Não foi possível salvar o lead/);
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
  assert.equal(await (await p.element('#f-data')).getAttribute('value'),'');assert.equal(await (await p.element('#f-cidade')).getAttribute('value'),'Cidade Editada QA');
 }
 await saveEditorAndWait(p);const saved=await crmState(p);
 assert.deepEqual(saved.leads.qa1,{...before.leads.qa1,cidade:'Cidade Editada QA',data:'',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 for(const [id,lead]of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(saved.leads[id],lead);
 assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);
 assert.match(Object.values(saved.activity).at(-1).action,/editou.*Ana QA/);
 assert.equal((await atomicBatches(p)).at(-1)['leads/qa1/data'],'');
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.deepEqual(await row(),{last:'—',idle:'—'});
 assert.equal(await (await p.element('[data-contact-id="qa1"]')).isEnabled(),true);
 assert.equal((await p.driver.findElements({css:'[data-complete-schedule-id="qa1"]'})).length,0);
 await p.click('button[onclick="openModal(\'qa1\')"]');assert.equal(await (await p.element('#f-data')).getAttribute('value'),'');
 await p.click('#modal-overlay button[onclick="closeModal()"]');assert.deepEqual(await crmState(p),saved);
});
scenario('limpar ultimo contato permanece vazio ate registro explicito de contato hoje',async p=>{
 await ownerFixture(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-data')).getAttribute('value'),'2026-01-01');
 await p.driver.executeScript('document.getElementById("f-data").value=""');await saveEditorAndWait(p);
 const cleared=await crmState(p);assert.equal(cleared.leads.qa1.data,'');
 await p.click('button[onclick="openModal(\'qa1\')"]');assert.equal(await (await p.element('#f-data')).getAttribute('value'),'');
 await p.fill('#f-notas','Revisao sem contato QA');await saveEditorAndWait(p);
 const edited=await crmState(p);assert.deepEqual(edited.leads.qa1,{...cleared.leads.qa1,notas:'Revisao sem contato QA',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 await p.click('[data-contact-id="qa1"]');await p.alert(/Registrar que o contato/);
 await p.driver.wait(async()=>(await crmState(p)).leads.qa1.data==='2026-11-30',5000);
 const contacted=await crmState(p);assert.deepEqual(contacted.leads.qa1,{...edited.leads.qa1,data:'2026-11-30',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 for(const [id,lead]of Object.entries(edited.leads))if(id!=='qa1')assert.deepEqual(contacted.leads[id],lead);
 assert.equal(Object.keys(contacted.activity).length,Object.keys(edited.activity).length+1);
 assert.equal(await (await p.element('[data-contact-id="qa1"]')).isEnabled(),false);
 await p.element('[data-complete-schedule-id="qa1"]');
 await p.click('button[onclick="openModal(\'qa1\')"]');assert.equal(await (await p.element('#f-data')).getAttribute('value'),'2026-11-30');
 await p.click('#modal-overlay button[onclick="closeModal()"]');assert.deepEqual(await crmState(p),contacted);
});

for(const origin of ['tabela','funil'])scenario('salvar editor pela '+origin+' apos exclusao recebida nao recria lead e permite continuar',async p=>{
 await ownerFixture(p);
 if(origin==='funil'){
  await p.click('button[onclick="switchTab(\'kanban\')"]');await p.element('#kanban');
  await p.click('.kcard[onclick="openModal(\'qa1\')"]');
 }else await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.fill('#f-nome','Ana Rascunho QA');await p.fill('#f-cidade','Cidade Rascunho QA');await p.fill('#f-notas','Notas nao salvas QA');
 const draft=()=>p.driver.executeScript('return [...document.querySelectorAll("#modal-overlay input,#modal-overlay select,#modal-overlay textarea")].map(e=>({id:e.id,value:e.value}))');
 const expectedDraft=await draft();
 // Snapshot fictício recebido antes de Salvar, não exclusão concorrente no Firebase real.
 const removed=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa1':null}).then(()=>done('ok'),e=>done(String(e)));`);
 assert.equal(removed,'ok');
 await p.driver.wait(()=>p.driver.executeScript('return arguments[0]==="tabela"?!document.querySelector("[data-contact-id=qa1]"):![...document.querySelectorAll(".kcard")].some(e=>e.getAttribute("onclick")===arguments[1])',origin,"openModal('qa1')"),10000);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.equal(Object.hasOwn(before.leads,'qa1'),false);
 for(let attempt=0;attempt<2;attempt++){
  await p.click('#save-lead-btn');await p.alert(/lead foi removido.*rascunho foi mantido/s);
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
  assert.deepEqual(await draft(),expectedDraft);
  assert.equal(await p.driver.executeScript('return document.getElementById("modal-overlay").classList.contains("open")'),true);
  assert.equal(await (await p.element('#save-lead-btn')).isEnabled(),true);
 }
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 await p.click('button[onclick="switchTab(\'leads\')"]');assert.equal((await listedIds(p)).includes('qa1'),false);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 if(origin==='tabela'){
  await p.click('button[onclick="openModal(\'qa2\')"]');await p.fill('#f-cidade','Outra Cidade QA');await saveEditorAndWait(p);
  const saved=await crmState(p);
  assert.equal(Object.hasOwn(saved.leads,'qa1'),false);
  assert.deepEqual(saved.leads.qa2,{...before.leads.qa2,cidade:'Outra Cidade QA',ig:before.leads.qa2.ig||'',wa:'',interesse:'',notas:'',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
  for(const [id,lead]of Object.entries(before.leads))if(id!=='qa2')assert.deepEqual(saved.leads[id],lead);
  assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);
 }else{
  await p.click('button[onclick="openModal()"]');await p.fill('#f-nome','Novo Explicito QA');await p.fill('#f-ig','@novo.explicito.qa');await saveEditorAndWait(p);
  const saved=await crmState(p),ids=Object.keys(saved.leads).filter(id=>!Object.hasOwn(before.leads,id));assert.equal(ids.length,1);
  const created=saved.leads[ids[0]];assert.equal(created.nome,'Novo Explicito QA');assert.equal(created.owner,'Pessoa QA');
  assert.equal(created.createdAt,Date.parse('2026-11-30T15:00:00Z'));assert.equal(created.updatedAt,created.createdAt);
  assert.equal(created.cidade,'');assert.equal(created.notas,'');assert.equal(created.data,'2026-11-30');assert.equal(created.proximoContato,'');
  for(const [id,lead]of Object.entries(before.leads))assert.deepEqual(saved.leads[id],lead);
  assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);assert.match(Object.values(saved.activity).at(-1).action,/adicionou.*Novo Explicito QA/);
 }
 const final=await crmState(p);for(const [id,activity]of Object.entries(before.activity))assert.deepEqual(final.activity[id],activity);
 assert.equal((await atomicBatches(p)).length,batches.length+1);
});

const queueText=p=>p.text('#queue-summary');
scenario('resumo da fila combina filtros e limpar pelo teclado preserva ordem dados e foco',async p=>{
 await ownerFixture(p);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.equal(await queueText(p),'7 de 7 leads nesta consulta · 1 atrasado · 1 para hoje · 1 futuro · 4 sem agendamento');
 assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false);
 assert.equal(await (await p.element('#queue-summary')).getAttribute('role'),'status');
 await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#filter-agenda','pendente');
 await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');await p.select('#order-leads','proximo');
 assert.deepEqual(await listedIds(p),['qa1','qa3']);
 assert.equal(await queueText(p),'2 de 7 leads nesta consulta · 1 atrasado · 1 para hoje · 0 futuros · 0 sem agendamento');
 await p.fill('#search','Carla');assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 0 futuros · 0 sem agendamento');
 const clear=await p.element('#clear-lead-filters');await clear.sendKeys(Key.ENTER);
 assert.deepEqual(await listedIds(p),['qa1','qa3','qa2','qa4','qa5','qa6','qa7']);
 assert.equal(await queueText(p),'7 de 7 leads nesta consulta · 1 atrasado · 1 para hoje · 1 futuro · 4 sem agendamento');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 for(const selector of ['#search','#filter-owner','#filter-agenda','#filter-status','#filter-seg'])assert.equal(await (await p.element(selector)).getAttribute('value'),'');
 assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('resumo conta agenda ausente ou invalida como sem agenda e informa consulta vazia sem gravar',async p=>{
 await ownerFixture(p);
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/proximoContato':'2026-02-30','leads/qa3/proximoContato':null,'leads/qa2/proximoContato':'data invalida QA'
 }).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(prepared,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.equal(await queueText(p),'7 de 7 leads nesta consulta · 0 atrasados · 0 para hoje · 0 futuros · 7 sem agendamento');
 await p.select('#filter-agenda','sem');assert.equal((await listedIds(p)).length,7);
 await p.select('#filter-agenda','futuro');assert.deepEqual(await listedIds(p),[]);
 assert.equal(await queueText(p),'0 de 7 leads nesta consulta · 0 atrasados · 0 para hoje · 0 futuros · 0 sem agendamento');
 await p.waitText('#tbody','Nenhum lead encontrado.');assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),true);
 await p.click('#clear-lead-filters');await p.fill('#search','sem correspondencia QA');
 assert.deepEqual(await listedIds(p),[]);await p.click('#clear-lead-filters');
 assert.equal((await listedIds(p)).length,7);assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('resumo acompanha snapshots recebidos no funil e reagendamento pelo editor sem perder consulta',async p=>{
 await ownerFixture(p);await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#order-leads','proximo');
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.element('#kanban');
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/proximoContato':'2026-12-01','leads/qa2':null,
  'leads/qa8':{nome:'Iris QA',seg:'Artesanato/Ateliê',status:'Fechado',owner:'Ana Equipe QA',data:'2026-01-01',proximoContato:'2026-11-30',updatedAt:8}
 }).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(result,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.deepEqual(await listedIds(p),['qa3','qa8','qa1']);
 assert.equal(await queueText(p),'3 de 7 leads nesta consulta · 0 atrasados · 2 para hoje · 1 futuro · 0 sem agendamento');
 assert.equal(await (await p.element('#filter-owner')).getAttribute('value'),'owner:Ana Equipe QA');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.click('button[onclick="openModal(\'qa3\')"]');
 await p.driver.executeScript('document.getElementById("f-proximo").value="2026-11-28"');await saveEditorAndWait(p);
 assert.deepEqual(await listedIds(p),['qa3','qa8','qa1']);
 assert.equal(await queueText(p),'3 de 7 leads nesta consulta · 1 atrasado · 1 para hoje · 1 futuro · 0 sem agendamento');
 const saved=await crmState(p);assert.equal(saved.leads.qa3.proximoContato,'2026-11-28');
 assert.equal(saved.leads.qa3.owner,before.leads.qa3.owner);assert.equal(saved.leads.qa3.data,before.leads.qa3.data);
 for(const [id,lead]of Object.entries(before.leads))if(id!=='qa3')assert.deepEqual(saved.leads[id],lead);
 assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);
 assert.equal((await atomicBatches(p)).length,batches.length+1);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
});

scenario('editar campos de lead com status legado preserva valor e falha conserva rascunho para retry',async p=>{
 await ownerFixture(p);
 const legacy='Aguardando retorno QA';
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/status':arguments[0],'leads/qa1/wa':'5551999990000','leads/qa1/cidade':'Cidade original QA',
  'leads/qa1/interesse':'Resina QA','leads/qa1/notas':'Nota original QA','leads/qa1/createdAt':10,
  'leads/qa1/qaMetadata':{origem:'legado ficticio'}
 }).then(()=>done('ok'),e=>done(String(e)));`,legacy);assert.equal(prepared,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-status')).getAttribute('value'),legacy);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#f-status [data-legacy-status]").length'),1);
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.fill('#f-cidade','Cidade revista QA');await p.fill('#f-notas','Revisão sem mudar etapa QA');
 await p.driver.executeScript('window.__qaFailNextActivityWrite=true');await p.click('#save-lead-btn');await p.alert(/Não foi possível salvar o lead/);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 assert.equal(await (await p.element('#f-status')).getAttribute('value'),legacy);
 assert.equal(await (await p.element('#f-cidade')).getAttribute('value'),'Cidade revista QA');
 assert.equal(await (await p.element('#f-notas')).getAttribute('value'),'Revisão sem mudar etapa QA');
 await saveEditorAndWait(p);
 const saved=await crmState(p);assert.deepEqual(saved.leads.qa1,{...before.leads.qa1,cidade:'Cidade revista QA',notas:'Revisão sem mudar etapa QA',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 for(const [id,lead]of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(saved.leads[id],lead);
 assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);
 assert.match(Object.values(saved.activity).at(-1).action,/editou.*Ana QA/);
 const batch=(await atomicBatches(p)).at(-1);assert.equal(batch['leads/qa1/status'],legacy);
 assert.deepEqual(Object.keys(batch).filter(key=>key.startsWith('leads/')).sort(),leadEditPaths('qa1').sort());
 await p.click('button[onclick="openModal(\'qa1\')"]');assert.equal(await (await p.element('#f-status')).getAttribute('value'),legacy);
 await p.click('#modal-overlay button[onclick="closeModal()"]');assert.deepEqual(await crmState(p),saved);
});
scenario('status legado e texto literal fica restrito ao lead aberto e mudanca explicita usa etapa conhecida',async p=>{
 await ownerFixture(p);
 const literal='<span id="qa-legacy-status">Etapa & "QA"</span>',other='Outro status legado QA';
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/status':arguments[0],'leads/qa2/status':arguments[1]
 }).then(()=>done('ok'),e=>done(String(e)));`,literal,other);assert.equal(prepared,'ok');
 const before=await crmState(p),writes=await crmWrites(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-status')).getAttribute('value'),literal);
 assert.deepEqual(await p.driver.executeScript('return [...document.querySelectorAll("#f-status [data-legacy-status]")].map(o=>({value:o.value,text:o.textContent}))'),[{value:literal,text:literal}]);
 assert.equal(await p.driver.executeScript('return document.getElementById("qa-legacy-status")'),null);
 await p.click('#modal-overlay button[onclick="closeModal()"]');await p.click('button[onclick="openModal(\'qa2\')"]');
 assert.equal(await (await p.element('#f-status')).getAttribute('value'),other);
 assert.deepEqual(await p.driver.executeScript('return [...document.querySelectorAll("#f-status [data-legacy-status]")].map(o=>o.value)'),[other]);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await p.select('#f-status','Em contato');await saveEditorAndWait(p);
 const saved=await crmState(p);
 assert.deepEqual(saved.leads.qa2,{...before.leads.qa2,status:'Em contato',wa:'',cidade:'',interesse:'',notas:'',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 assert.deepEqual(saved.leads.qa1,before.leads.qa1);
 for(const [id,lead]of Object.entries(before.leads))if(id!=='qa2')assert.deepEqual(saved.leads[id],lead);
 assert.match(Object.values(saved.activity).at(-1).action,/atualizou.*Bruno QA.*Em contato/);
 await p.click('button[onclick="openModal()"]');
 assert.equal(await (await p.element('#f-status')).getAttribute('value'),'Prospect');
 assert.deepEqual(await p.driver.executeScript('return [...document.getElementById("f-status").options].map(o=>o.value)'),['Prospect','Primeiro contato','Em contato','Catálogo enviado','Em fechamento','Fechado','Perdido']);
 await p.click('#modal-overlay button[onclick="closeModal()"]');assert.deepEqual(await crmState(p),saved);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-status')).getAttribute('value'),literal);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#f-status [data-legacy-status]").length'),1);
 await p.click('#modal-overlay button[onclick="closeModal()"]');assert.deepEqual(await crmState(p),saved);
});

scenario('busca ignora acentos caixa e espacos nas pontas combinando a fila existente sem gravar',async p=>{
 await ownerFixture(p);
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/nome':'João Ávila QA','leads/qa1/ig':'@joao.avila.qa','leads/qa3/nome':'Joana QA'
 }).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(prepared,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#filter-agenda','pendente');
 await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');await p.select('#order-leads','proximo');
 for(const query of ['  ATELIE  ','atelie\u0302','  JOÃ  ']){
  await p.fill('#search',query);assert.deepEqual(await listedIds(p),['qa1','qa3']);
  assert.equal(await queueText(p),'2 de 7 leads nesta consulta · 1 atrasado · 1 para hoje · 0 futuros · 0 sem agendamento');
 }
 for(const query of ['  JOAO AVILA  ','joa\u0303o a\u0301vila','  @JOAO.AVILA.QA  ']){
  await p.fill('#search',query);assert.deepEqual(await listedIds(p),['qa1']);
  assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 1 atrasado · 0 para hoje · 0 futuros · 0 sem agendamento');
 }
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),[]);
 await p.waitText('#tbody','Nenhum lead encontrado.');await p.select('#filter-status','Prospect');
 assert.deepEqual(await listedIds(p),['qa1']);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-nome')).getAttribute('value'),'João Ávila QA');
 assert.equal(await (await p.element('#f-ig')).getAttribute('value'),'@joao.avila.qa');
 assert.equal(await (await p.element('#f-seg')).getAttribute('value'),'Artesanato/Ateliê');
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('busca em branco restaura consulta e texto literal permanece seguro em snapshots e retorno do funil',async p=>{
 await ownerFixture(p);
 const literal='<span id="qa-search-name">Árvore & "QA"</span>';
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/nome':arguments[0]
 }).then(()=>done('ok'),e=>done(String(e)));`,literal);assert.equal(prepared,'ok');
 await p.select('#order-leads','proximo');await p.fill('#search','  ARVORE & "qa"  ');
 assert.deepEqual(await listedIds(p),['qa1']);await p.waitText('#tbody',literal);
 assert.equal(await p.driver.executeScript('return document.getElementById("qa-search-name")'),null);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.fill('#search','   ');assert.deepEqual(await listedIds(p),['qa1','qa3','qa2','qa4','qa5','qa6','qa7']);
 await p.fill('#search','arvore & qa');assert.deepEqual(await listedIds(p),[]);
 await p.fill('#search','  ÁRVORE  ');assert.deepEqual(await listedIds(p),['qa1']);
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#search')).getAttribute('value'),'  ÁRVORE  ');
 assert.deepEqual(await listedIds(p),['qa1']);assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 const changed=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa1/nome':'Nome atualizado QA'}).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(changed,'ok');
 const received=await crmState(p),receivedWrites=await crmWrites(p),receivedBatches=await atomicBatches(p);
 await p.click('button[onclick="switchTab(\'leads\')"]');assert.deepEqual(await listedIds(p),[]);
 assert.equal(await queueText(p),'0 de 7 leads nesta consulta · 0 atrasados · 0 para hoje · 0 futuros · 0 sem agendamento');
 await p.click('#clear-lead-filters');assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.deepEqual(await listedIds(p),['qa1','qa3','qa2','qa4','qa5','qa6','qa7']);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.deepEqual(await crmState(p),received);assert.deepEqual(await crmWrites(p),receivedWrites);assert.deepEqual(await atomicBatches(p),receivedBatches);
});

scenario('agenda separa hoje de atrasados combinando responsavel busca status segmento e resumo sem gravar',async p=>{
 await ownerFixture(p);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','proximo');await p.select('#filter-owner','owner:Ana Equipe QA');
 await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');
 await p.select('#filter-agenda','hoje');assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 0 futuros · 0 sem agendamento');
 await p.fill('#search','@ana.qa');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await p.fill('#search','');await p.select('#filter-agenda','atrasado');assert.deepEqual(await listedIds(p),['qa1']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 1 atrasado · 0 para hoje · 0 futuros · 0 sem agendamento');
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'atrasado');assert.deepEqual(await listedIds(p),['qa1']);
 await p.select('#filter-agenda','pendente');assert.deepEqual(await listedIds(p),['qa1','qa3']);
 await p.click('#clear-lead-filters');assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'');
 assert.deepEqual(await listedIds(p),['qa1','qa3','qa2','qa4','qa5','qa6','qa7']);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('agenda exata exclui datas invalidas e acompanha reagendamento sem alterar contato ou responsavel',async p=>{
 await ownerFixture(p);
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa4/proximoContato':'2026-02-30','leads/qa5/proximoContato':'invalida QA'}).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(result,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#filter-agenda','hoje');assert.deepEqual(await listedIds(p),['qa3']);
 await p.select('#filter-agenda','atrasado');assert.deepEqual(await listedIds(p),['qa1']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.click('button[onclick="openModal(\'qa1\')"]');await p.driver.executeScript('document.getElementById("f-proximo").value="2026-11-30"');await saveEditorAndWait(p);
 assert.deepEqual(await listedIds(p),[]);assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'atrasado');
 await p.select('#filter-agenda','hoje');assert.deepEqual(await listedIds(p),['qa1','qa3']);
 const saved=await crmState(p);assert.equal(saved.leads.qa1.proximoContato,'2026-11-30');assert.equal(saved.leads.qa1.data,before.leads.qa1.data);assert.equal(saved.leads.qa1.owner,before.leads.qa1.owner);
 for(const [id,lead]of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(saved.leads[id],lead);
 assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);assert.equal((await atomicBatches(p)).length,batches.length+1);
});

scenario('status legado e ausente permanecem visiveis no funil e filtro literal combina fila sem gravar',async p=>{
 await ownerFixture(p);
 const literal='<span id="qa-kanban-status">Aguardando & "QA"</span>',other='Retorno legado QA';
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/status':arguments[0],'leads/qa3/status':arguments[1],'leads/qa4/status':null,'leads/qa5/status':''
 }).then(()=>done('ok'),e=>done(String(e)));`,literal,other);assert.equal(prepared,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 const options=await p.driver.executeScript('return [...document.getElementById("filter-status").options].map(o=>({value:o.value,text:o.textContent,children:o.children.length}))');
 assert.deepEqual(options.find(o=>o.value===literal),{value:literal,text:'Legado: '+literal,children:0});
 assert.deepEqual(options.find(o=>o.value===other),{value:other,text:'Legado: '+other,children:0});
 assert.equal(await p.driver.executeScript('return document.getElementById("qa-kanban-status")'),null);
 await p.select('#filter-status',literal);await p.select('#filter-owner','owner:Ana Equipe QA');
 await p.select('#filter-agenda','atrasado');await p.select('#filter-seg','Artesanato/Ateliê');await p.select('#order-leads','proximo');await p.fill('#search','@ana.qa');
 assert.deepEqual(await listedIds(p),['qa1']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 1 atrasado · 0 para hoje · 0 futuros · 0 sem agendamento');
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7,'nenhum lead fica oculto ou duplicado no funil global');
 assert.deepEqual(await p.driver.executeScript('return [...document.querySelectorAll("[data-legacy-column] .kcard")].map(e=>e.getAttribute("onclick")).sort()'),
  ["openModal('qa1')","openModal('qa3')","openModal('qa4')","openModal('qa5')"]);
 await p.waitText('[data-legacy-column] .kol-header','Outros status');
 assert.equal(await p.driver.executeScript('return [...document.querySelectorAll("[data-legacy-column] .kcard")].find(e=>e.getAttribute("onclick")===arguments[0]).querySelector(".kcard-status").textContent',"openModal('qa1')"),'Status: '+literal);
 assert.equal(await p.driver.executeScript('return [...document.querySelectorAll("[data-legacy-column] .kcard-status")].filter(e=>e.textContent==="Status: Sem status definido").length'),2);
 assert.equal(await p.driver.executeScript('return document.getElementById("qa-kanban-status")'),null);
 await p.click('.kcard[onclick="openModal(\'qa1\')"]');assert.equal(await (await p.element('#f-status')).getAttribute('value'),literal);
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-status')).getAttribute('value'),literal);assert.deepEqual(await listedIds(p),['qa1']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('status legado selecionado acompanha edicao e desaparece sem perder outros filtros apos ultimo registro mudar',async p=>{
 await ownerFixture(p);const legacy='Aguardando retorno QA';
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/status':arguments[0],'leads/qa3/status':arguments[0],
  'leads/qa1/wa':'5551999990000','leads/qa1/cidade':'Cidade QA','leads/qa1/interesse':'Resina QA','leads/qa1/notas':'Nota QA',
  'leads/qa1/createdAt':10,'leads/qa1/metadataQA':{origem:'legado ficticio'}
 }).then(()=>done('ok'),e=>done(String(e)));`,legacy);assert.equal(prepared,'ok');
 await p.select('#filter-status',legacy);await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#filter-agenda','pendente');
 await p.select('#filter-seg','Artesanato/Ateliê');await p.select('#order-leads','proximo');
 const before=await crmState(p),batches=await atomicBatches(p);assert.deepEqual(await listedIds(p),['qa1','qa3']);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 await p.click('.kcard[onclick="openModal(\'qa1\')"]');await p.select('#f-status','Em contato');await saveEditorAndWait(p);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("[data-legacy-column] .kcard").length'),1);
 const saved=await crmState(p);assert.deepEqual(saved.leads.qa1,{...before.leads.qa1,status:'Em contato',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 for(const [id,lead]of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(saved.leads[id],lead);
 assert.equal(Object.keys(saved.activity).length,Object.keys(before.activity).length+1);
 assert.equal((await atomicBatches(p)).length,batches.length+1);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-status')).getAttribute('value'),legacy);assert.deepEqual(await listedIds(p),['qa3']);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 const changed=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa3/status':'Prospect'}).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(changed,'ok');
 const received=await crmState(p),receivedWrites=await crmWrites(p),receivedBatches=await atomicBatches(p);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("[data-legacy-column]").length'),0);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-status')).getAttribute('value'),'');assert.deepEqual(await listedIds(p),['qa1','qa3']);
 assert.equal(await (await p.element('#filter-owner')).getAttribute('value'),'owner:Ana Equipe QA');
 assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'pendente');
 assert.equal(await (await p.element('#filter-seg')).getAttribute('value'),'Artesanato/Ateliê');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.equal(await p.driver.executeScript('return [...document.getElementById("filter-status").options].some(o=>o.value===arguments[0])',legacy),false);
 assert.deepEqual(await crmState(p),received);assert.deepEqual(await crmWrites(p),receivedWrites);assert.deepEqual(await atomicBatches(p),receivedBatches);
});

async function nextWeekFixture(p,dates){
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],changes={};
  arguments[0].forEach((date,index)=>changes['leads/qa'+(index+1)+'/proximoContato']=date);
  window.firebase.database().ref().update(changes).then(()=>done('ok'),e=>done(String(e)));`,dates);
 assert.equal(result,'ok');
}
scenario('proximos sete dias incluem hoje e sexta borda combinando filtros resumo e limpeza sem gravar',async p=>{
 await ownerFixture(p);await nextWeekFixture(p,['2026-11-29','2026-11-30','2026-12-01','2026-12-06','2026-12-07','2026-11-31',null]);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','proximo');await p.select('#filter-agenda','semana');
 assert.deepEqual(await listedIds(p),['qa2','qa3','qa4']);
 assert.equal(await queueText(p),'3 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 2 futuros · 0 sem agendamento');
 await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');
 await p.fill('#search','  CARLA  ');assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 0 atrasados · 0 para hoje · 1 futuro · 0 sem agendamento');
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await p.click('#clear-lead-filters');assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.deepEqual(await listedIds(p),['qa1','qa2','qa3','qa4','qa5','qa6','qa7']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
for(const fixture of [
 {label:'virada de ano',instant:'2027-01-01T01:30:00Z',dates:['2026-12-30','2026-12-31','2027-01-01','2027-01-06','2027-01-07','2027-02-30',null]},
 {label:'fevereiro bissexto',instant:'2028-02-28T01:30:00Z',dates:['2028-02-26','2028-02-27','2028-02-29','2028-03-04','2028-03-05','2028-02-30',null]}
])scenario('semana usa hoje local em Sao Paulo na '+fixture.label+' e acompanha snapshot no funil',async p=>{
 await fixedCalendar(p,'America/Sao_Paulo',fixture.instant);await login(p,'/?qaOwners=mixed');
 await nextWeekFixture(p,fixture.dates);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','proximo');await p.select('#filter-agenda','semana');
 assert.deepEqual(await listedIds(p),['qa2','qa3','qa4']);
 assert.equal(await queueText(p),'3 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 2 futuros · 0 sem agendamento');
 await p.click('button[onclick="switchTab(\'kanban\')"]');assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'semana');assert.deepEqual(await listedIds(p),['qa2','qa3','qa4']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa4/proximoContato':arguments[0]}).then(()=>done('ok'),e=>done(String(e)));`,fixture.dates[4]);assert.equal(result,'ok');
 const received=await crmState(p),receivedWrites=await crmWrites(p),receivedBatches=await atomicBatches(p);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'semana');assert.deepEqual(await listedIds(p),['qa2','qa3']);
 assert.equal(await queueText(p),'2 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 1 futuro · 0 sem agendamento');
 assert.deepEqual(await crmState(p),received);assert.deepEqual(await crmWrites(p),receivedWrites);assert.deepEqual(await atomicBatches(p),receivedBatches);
});


async function contactPeriod(p,from,until){
 await p.driver.executeScript(`for(const [id,value] of Object.entries(arguments[0])){
  const input=document.getElementById(id);input.value=value;
  input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
 }`,{'filter-contact-from':from,'filter-contact-until':until});
}
scenario('periodo de proximo contato inclui bordas limites independentes e datas fora da semana sem gravar',async p=>{
 await ownerFixture(p);await nextWeekFixture(p,['2026-11-29','2026-11-30','2026-12-01','2027-01-01','2027-01-02','2026-11-31',null]);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);await p.select('#order-leads','proximo');
 await contactPeriod(p,'2026-11-30','2027-01-01');
 assert.deepEqual(await listedIds(p),['qa2','qa3','qa4']);
 assert.equal(await queueText(p),'3 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 2 futuros · 0 sem agendamento');
 await contactPeriod(p,'2027-01-01','2027-01-01');assert.deepEqual(await listedIds(p),['qa4']);
 await contactPeriod(p,'2027-01-01','');assert.deepEqual(await listedIds(p),['qa4','qa5']);
 await contactPeriod(p,'','2026-11-30');assert.deepEqual(await listedIds(p),['qa1','qa2']);
 await contactPeriod(p,'2028-02-29','2028-03-01');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await contactPeriod(p,'','');assert.deepEqual(await listedIds(p),['qa1','qa2','qa3','qa4','qa5','qa6','qa7']);
 assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false,'só ordem não habilita limpar');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('periodo combina responsavel agenda status segmento busca e erro recupera ao limpar sem perder ordem',async p=>{
 await ownerFixture(p);await nextWeekFixture(p,['2026-11-29','2026-11-30','2026-12-01','2026-12-06','2026-12-07','2026-11-31',null]);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','proximo');await contactPeriod(p,'2026-11-30','2026-12-07');
 await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');
 await p.select('#filter-agenda','semana');await p.fill('#search','  CARLA  ');
 assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 0 atrasados · 0 para hoje · 1 futuro · 0 sem agendamento');
 await contactPeriod(p,'2026-12-07','2026-11-30');
 await p.waitText('#contact-period-error','A data final do próximo contato deve ser igual ou posterior à inicial.');
 assert.deepEqual(await listedIds(p),[]);assert.equal(await queueText(p),'Período de próximo contato inválido.');
 await p.waitText('#tbody','Corrija o período para consultar os leads.');
 await p.click('button[onclick="switchTab(\'kanban\')"]');assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7);
 await p.click('button[onclick="switchTab(\'leads\')"]');await p.waitText('#contact-period-error','posterior à inicial.');
 await contactPeriod(p,'2026-11-30','2026-12-07');assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await p.driver.executeScript('return document.getElementById("contact-period-error").hidden'),true);
 await p.select('#filter-agenda','sem');assert.deepEqual(await listedIds(p),[],'sem agenda não atende a um limite de data válido');
 await (await p.element('#clear-lead-filters')).sendKeys(Key.ENTER);
 assert.deepEqual(await p.driver.executeScript('return ["search","filter-status","filter-seg","filter-owner","filter-agenda","filter-contact-from","filter-contact-until"].map(id=>document.getElementById(id).value)'),['','','','','','','']);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.deepEqual(await listedIds(p),['qa1','qa2','qa3','qa4','qa5','qa6','qa7']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('periodo preservado acompanha snapshot no funil e reagendamento explicito sem alterar ultimo contato',async p=>{
 await ownerFixture(p);await nextWeekFixture(p,['2026-11-29','2026-11-30','2026-12-01','2026-12-06','2026-12-07','2026-11-31',null]);
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa3/ig':'@periodo.qa','leads/qa3/wa':'5551999990000','leads/qa3/interesse':'Resina QA',
  'leads/qa3/cidade':'Cidade QA','leads/qa3/notas':'Nota do periodo QA','leads/qa3/createdAt':10,'leads/qa3/metadataQA':{origem:'fixture isolada'}
 }).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(prepared,'ok');
 await p.select('#order-leads','proximo');await contactPeriod(p,'2026-12-01','2026-12-06');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);assert.deepEqual(await listedIds(p),['qa3','qa4']);
 await p.click('button[onclick="switchTab(\'kanban\')"]');assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7);
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa4/proximoContato':'2026-12-07'}).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(result,'ok');
 const received=await crmState(p),receivedWrites=await crmWrites(p),receivedBatches=await atomicBatches(p);
 await p.click('button[onclick="switchTab(\'leads\')"]');assert.deepEqual(await listedIds(p),['qa3']);
 assert.deepEqual(await p.driver.executeScript('return ["filter-contact-from","filter-contact-until"].map(id=>document.getElementById(id).value)'),['2026-12-01','2026-12-06']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 0 atrasados · 0 para hoje · 1 futuro · 0 sem agendamento');
 assert.deepEqual(await crmState(p),received);assert.deepEqual(await crmWrites(p),receivedWrites);assert.deepEqual(await atomicBatches(p),receivedBatches);
 await p.click('button[onclick="openModal(\'qa3\')"]');await setNextContact(p,'2026-12-07');await saveEditorAndWait(p);
 assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 const saved=await crmState(p);assert.deepEqual(saved.leads.qa3,{...received.leads.qa3,proximoContato:'2026-12-07',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 for(const [id,lead]of Object.entries(received.leads))if(id!=='qa3')assert.deepEqual(saved.leads[id],lead);
 assert.equal(saved.leads.qa3.data,before.leads.qa3.data);assert.equal(saved.leads.qa3.owner,before.leads.qa3.owner);
 assert.equal(Object.keys(saved.activity).length,Object.keys(received.activity).length+1);assert.equal((await atomicBatches(p)).length,receivedBatches.length+1);
 await contactPeriod(p,'2026-12-07','2026-12-07');assert.deepEqual(await listedIds(p),['qa3','qa4','qa5']);
 assert.deepEqual(await crmState(p),saved);
 const editBatch=(await atomicBatches(p)).at(-1),newWrites=(await crmWrites(p)).slice(receivedWrites.length);
 assert.deepEqual(Object.keys(editBatch).filter(path=>path.startsWith('leads/')).sort(),leadEditPaths('qa3').sort());
 assert.equal(Object.keys(editBatch).filter(path=>path.startsWith('activity/')).length,1);
 assert.equal(newWrites.length,leadEditPaths('qa3').length+1);
 assert.equal(writes.length+1,receivedWrites.length);assert.equal(batches.length+1,receivedBatches.length);
});


async function lastContactFixture12(p){
 await ownerFixture(p);
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/data':'2026-11-29','leads/qa2/data':'2026-11-30','leads/qa3/data':'',
  'leads/qa4/data':'2026-02-30','leads/qa5/data':null,'leads/qa6/data':'2026-11-29',
  'leads/qa6/nome':'Ana QA','leads/qa7/data':'2026-12-01',
  'leads/qa3/metadataQA':{origem:'fixture local acompanhamento'}
 }).then(()=>done('ok'),e=>done(String(e)));`);
 assert.equal(result,'ok');
}
const oldestContactIds12=['qa3','qa4','qa5','qa1','qa6','qa2','qa7'];
scenario('ultimo contato ordena ausentes invalidos datas e empates sem mudar ordem padrao ou dados',async p=>{
 await lastContactFixture12(p);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'updated');
 assert.deepEqual(await listedIds(p),['qa7','qa6','qa5','qa4','qa3','qa1','qa2']);
 await p.select('#order-leads','antigo');assert.deepEqual(await listedIds(p),oldestContactIds12);
 assert.equal(await queueText(p),'7 de 7 leads nesta consulta · 1 atrasado · 1 para hoje · 1 futuro · 4 sem agendamento');
 assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false);
 await p.select('#order-leads','proximo');
 assert.deepEqual(await listedIds(p),['qa1','qa3','qa2','qa6','qa4','qa5','qa7']);
 await p.select('#order-leads','antigo');assert.deepEqual(await listedIds(p),oldestContactIds12);
 await p.select('#order-leads','updated');assert.deepEqual(await listedIds(p),['qa7','qa6','qa5','qa4','qa3','qa1','qa2']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('ultimo contato combina filtros periodo e resumo e permanece ao limpar pelo teclado e voltar do funil',async p=>{
 await lastContactFixture12(p);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','antigo');await p.select('#filter-owner','owner:Ana Equipe QA');
 await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');await p.select('#filter-agenda','pendente');
 assert.deepEqual(await listedIds(p),['qa3','qa1']);
 assert.equal(await queueText(p),'2 de 7 leads nesta consulta · 1 atrasado · 1 para hoje · 0 futuros · 0 sem agendamento');
 await contactPeriod(p,'2026-11-30','2026-12-01');await p.fill('#search','  CARLA  ');
 assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 0 futuros · 0 sem agendamento');
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'antigo');assert.deepEqual(await listedIds(p),['qa3']);
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await contactPeriod(p,'2026-12-01','2026-11-30');assert.equal(await queueText(p),'Período de próximo contato inválido.');
 await (await p.element('#clear-lead-filters')).sendKeys(Key.ENTER);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'antigo');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.deepEqual(await listedIds(p),oldestContactIds12);
 assert.deepEqual(await p.driver.executeScript('return ["search","filter-status","filter-seg","filter-owner","filter-agenda","filter-contact-from","filter-contact-until"].map(id=>document.getElementById(id).value)'),['','','','','','','']);
 assert.equal(await p.driver.executeScript('return document.getElementById("contact-period-error").hidden'),true);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('ultimo contato acompanha snapshot e contato explicito com cancelamento falha espera e preservacao da agenda',async p=>{
 await lastContactFixture12(p);await p.select('#order-leads','antigo');
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa7/data':'2026-11-28'}).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(result,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p),receivedOrder=['qa3','qa4','qa5','qa7','qa1','qa6','qa2'];
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'antigo');assert.deepEqual(await listedIds(p),receivedOrder);
 await p.click('[data-contact-id="qa3"]');const dialog=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await dialog.getText(),/foi realizado hoje/);await dialog.dismiss();
 assert.deepEqual(await listedIds(p),receivedOrder);assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await p.driver.executeScript('window.__qaFailNextActivityWrite=true');
 await p.click('[data-contact-id="qa3"]');await p.alert(/próximo agendamento será mantido/);await p.alert(/Não foi possível registrar o contato/);
 await p.driver.wait(async()=>await (await p.element('[data-contact-id="qa3"]')).isEnabled(),10000);
 assert.deepEqual(await listedIds(p),receivedOrder);assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');
 try{
  await p.click('[data-contact-id="qa3"]');await p.alert(/próximo agendamento será mantido/);await p.waitText('[data-contact-id="qa3"]','Registrando...');
  assert.equal(await (await p.element('[data-contact-id="qa3"]')).isEnabled(),false);
  assert.deepEqual(await listedIds(p),receivedOrder);assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 }finally{await p.driver.executeScript('window.__qaReleaseLeadWrite?.()');}
 await waitContactRecorded(p,'qa3','2026-11-30');
 assert.deepEqual(await listedIds(p),['qa4','qa5','qa7','qa1','qa6','qa2','qa3']);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'antigo');
 const saved=await crmState(p);
 assert.deepEqual(saved.leads.qa3,{...before.leads.qa3,data:'2026-11-30',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 for(const [id,lead]of Object.entries(before.leads))if(id!=='qa3')assert.deepEqual(saved.leads[id],lead);
 assert.deepEqual(Object.fromEntries(Object.entries(saved.activity).filter(([id])=>Object.hasOwn(before.activity,id))),before.activity);
 const added=Object.keys(saved.activity).filter(id=>!Object.hasOwn(before.activity,id));assert.equal(added.length,1);
 assert.match(saved.activity[added[0]].action,/registrou contato realizado hoje.*Carla QA/);
 const newBatches=(await atomicBatches(p)).slice(batches.length);assert.equal(newBatches.length,1);
 assert.deepEqual(Object.keys(newBatches[0]).sort(),['leads/qa3/data','leads/qa3/updatedAt','activity/'+added[0]].sort());
 assert.deepEqual(newBatches[0],{'leads/qa3/data':'2026-11-30','leads/qa3/updatedAt':Date.parse('2026-11-30T15:00:00Z'),['activity/'+added[0]]:saved.activity[added[0]]});
 assert.equal((await crmWrites(p)).length,writes.length+3);
 assert.equal(await queueText(p),'7 de 7 leads nesta consulta · 1 atrasado · 1 para hoje · 1 futuro · 4 sem agendamento');
});

async function lastContactFilterFixture13(p,instant='2026-11-30T15:00:00Z'){
 await fixedCalendar(p,'America/Sao_Paulo',instant);await login(p,'/?qaOwners=mixed');
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({
  'leads/qa1/data':'2026-11-22','leads/qa2/data':'2026-11-21','leads/qa3/data':'',
  'leads/qa4/data':'2026-02-30','leads/qa5/data':null,'leads/qa6/data':'2026-11-23',
  'leads/qa7/data':'2026-12-01','leads/qa1/metadataQA':{origem:'consulta isolada'},
  'leads/qa8':{nome:'Iara QA',seg:'Artesanato/Ateliê',status:'Prospect',data:'2026-11-30',updatedAt:8}
 }).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(result,'ok');
}
scenario('filtro de ultimo contato separa mais de sete dias de datas ausentes invalidas e futuras sem gravar',async p=>{
 await lastContactFilterFixture13(p,'2026-12-01T01:30:00Z');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.equal(await (await p.element('#filter-last-contact')).getAttribute('value'),'');
 assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false);
 assert.equal(await (await p.element('#filter-last-contact')).getAttribute('aria-describedby'),'last-contact-help');
 await p.select('#filter-last-contact','antigo');
 assert.deepEqual(await listedIds(p),['qa1','qa2'],'inclui Fechado e oito/nove dias, exclui sete, hoje e futuro pelo dia local');
 assert.equal(await queueText(p),'2 de 8 leads nesta consulta · 1 atrasado · 0 para hoje · 1 futuro · 0 sem agendamento');
 assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),true);
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),['qa2']);
 await p.select('#filter-status','');await p.select('#filter-last-contact','sem');
 assert.deepEqual(await listedIds(p),['qa5','qa4','qa3']);
 await p.select('#order-leads','antigo');assert.deepEqual(await listedIds(p),['qa3','qa4','qa5']);
 await p.select('#filter-last-contact','');assert.deepEqual(await listedIds(p),['qa3','qa4','qa5','qa2','qa1','qa6','qa8','qa7']);
 assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('filtro de ultimo contato combina toda a consulta periodo resumo funil e limpeza pelo teclado',async p=>{
 await lastContactFilterFixture13(p);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','proximo');await p.select('#filter-last-contact','antigo');
 await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#filter-status','Prospect');
 await p.select('#filter-seg','Artesanato/Ateliê');await p.select('#filter-agenda','pendente');
 await contactPeriod(p,'2026-11-29','2026-11-30');await p.fill('#search','  ANA QA  ');
 assert.deepEqual(await listedIds(p),['qa1']);
 assert.equal(await queueText(p),'1 de 8 leads nesta consulta · 1 atrasado · 0 para hoje · 0 futuros · 0 sem agendamento');
 await p.click('button[onclick="switchTab(\'kanban\')"]');assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),8);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-last-contact')).getAttribute('value'),'antigo');assert.deepEqual(await listedIds(p),['qa1']);
 await p.select('#filter-last-contact','sem');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await contactPeriod(p,'2026-12-01','2026-11-30');assert.equal(await queueText(p),'Período de próximo contato inválido.');
 await (await p.element('#clear-lead-filters')).sendKeys(Key.ENTER);
 assert.equal(await (await p.element('#filter-last-contact')).getAttribute('value'),'');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.equal(await p.driver.executeScript('return document.getElementById("contact-period-error").hidden'),true);
 assert.equal((await listedIds(p)).length,8);assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('filtro de ultimo contato acompanha snapshot e contato confirmado somente apos sucesso com agenda preservada',async p=>{
 await lastContactFilterFixture13(p);await p.select('#filter-last-contact','antigo');await p.select('#order-leads','antigo');
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa6/data':'2026-11-20'}).then(()=>done('ok'),e=>done(String(e)));`);assert.equal(result,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-last-contact')).getAttribute('value'),'antigo');assert.deepEqual(await listedIds(p),['qa6','qa2','qa1']);
 await p.click('[data-contact-id="qa1"]');const cancel=await p.driver.wait(until.alertIsPresent(),10000);await cancel.dismiss();
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 await p.driver.executeScript('window.__qaFailNextActivityWrite=true');
 await p.click('[data-contact-id="qa1"]');await p.alert(/próximo agendamento será mantido/);await p.alert(/Não foi possível registrar o contato/);
 await p.driver.wait(async()=>await (await p.element('[data-contact-id="qa1"]')).isEnabled(),10000);
 assert.deepEqual(await listedIds(p),['qa6','qa2','qa1']);assert.deepEqual(await crmState(p),before);
 assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');
 try{
  await p.click('[data-contact-id="qa1"]');await p.alert(/próximo agendamento será mantido/);await p.waitText('[data-contact-id="qa1"]','Registrando...');
  assert.deepEqual(await listedIds(p),['qa6','qa2','qa1']);assert.equal(await (await p.element('[data-contact-id="qa1"]')).isEnabled(),false);
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);
 }finally{await p.driver.executeScript('window.__qaReleaseLeadWrite?.()');}
 await p.driver.wait(async()=>!(await listedIds(p)).includes('qa1'),10000);
 assert.deepEqual(await listedIds(p),['qa6','qa2']);assert.equal(await (await p.element('#filter-last-contact')).getAttribute('value'),'antigo');
 const saved=await crmState(p);assert.deepEqual(saved.leads.qa1,{...before.leads.qa1,data:'2026-11-30',updatedAt:Date.parse('2026-11-30T15:00:00Z')});
 for(const [id,lead]of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(saved.leads[id],lead);
 assert.deepEqual(Object.fromEntries(Object.entries(saved.activity).filter(([id])=>Object.hasOwn(before.activity,id))),before.activity);
 const added=Object.keys(saved.activity).filter(id=>!Object.hasOwn(before.activity,id));assert.equal(added.length,1);
 assert.match(saved.activity[added[0]].action,/registrou contato realizado hoje.*Ana QA/);
 const newBatches=(await atomicBatches(p)).slice(batches.length);assert.equal(newBatches.length,1);
 assert.deepEqual(newBatches[0],{'leads/qa1/data':'2026-11-30','leads/qa1/updatedAt':Date.parse('2026-11-30T15:00:00Z'),['activity/'+added[0]]:saved.activity[added[0]]});
 assert.equal((await crmWrites(p)).length,writes.length+3);
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,8);
 assert.deepEqual(await crmState(p),saved);
});

scenario('abas continuam clicaveis abaixo do cabecalho fixo apos rolar e modal permanece acima delas',async p=>{
 await ownerFixture(p);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 for(const width of [1440,390]){
  await p.driver.manage().window().setRect({width,height:650});
  await p.driver.executeScript('window.scrollTo(0,document.documentElement.scrollHeight)');
  const layout=await p.driver.executeScript(`const button=document.querySelector('button[onclick="switchTab(\\'kanban\\')"]'),r=button.getBoundingClientRect(),topbar=document.querySelector('.topbar').getBoundingClientRect();
   const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   return {scrolled:window.scrollY>0,top:r.top,headerBottom:topbar.bottom,clickable:button===hit||button.contains(hit)};`);
  assert.equal(layout.scrolled,true);assert.equal(layout.clickable,true);assert.ok(layout.top>=layout.headerBottom,'aba não fica sob o cabeçalho');
  await p.click('button[onclick="switchTab(\'kanban\')"]');assert.equal(await p.driver.executeScript('return window.scrollY'),0);assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7);
  await p.click('.kcard[onclick="openModal(\'qa1\')"]');
  assert.equal(await p.driver.executeScript(`const r=document.querySelector('.nav-tab').getBoundingClientRect();return !!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('#modal-overlay');`),true,'modal cobre as abas');
  await p.click('#modal-overlay button[onclick="closeModal()"]');
  await p.click('button[onclick="switchTab(\'leads\')"]');assert.equal(await p.driver.executeScript('return window.scrollY'),0);assert.equal((await listedIds(p)).length,7);
 }
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});

async function checkPendingEditor13(p){
 const selector='button[onclick="openModal(\'qa1\')"]';
 assert.equal(await (await p.element(selector)).isEnabled(),false);
 await p.driver.executeScript('document.querySelector(arguments[0]).dispatchEvent(new Event("click",{bubbles:true}))',selector);
 assert.equal(await p.driver.executeScript('return document.getElementById("modal-overlay").classList.contains("open")'),false);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 await p.click('.kcard[onclick="openModal(\'qa1\')"]');
 assert.equal(await p.driver.executeScript('return document.getElementById("modal-overlay").classList.contains("open")'),false);
 await p.click('.kcard[onclick="openModal(\'qa2\')"]');
 assert.equal(await (await p.element('#f-nome')).getAttribute('value'),'Bruno QA','outro lead continua editavel');
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 await p.click('button[onclick="switchTab(\'leads\')"]');
}
scenario('registro de contato pendente bloqueia editor na tabela e funil evitando formulario com data antiga',async p=>{
 await login(p);const [,today,future]=await contactDates(p);await schedule(p,'qa1',future);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');
 try{
  await (await contactButton(p)).click();await p.alert(/próximo agendamento será mantido/);await p.waitText('[data-contact-id="qa1"]','Registrando...');
  await checkPendingEditor13(p);
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 }finally{await p.driver.executeScript('window.__qaReleaseLeadWrite?.()');}
 await waitContactRecorded(p,'qa1',today);
 const recorded=await crmState(p);
 assert.deepEqual(recorded.leads.qa1,{...before.leads.qa1,data:today,updatedAt:recorded.leads.qa1.updatedAt});
 assert.deepEqual(recorded.leads.qa2,before.leads.qa2);
 assert.equal(Object.keys(recorded.activity).length,Object.keys(before.activity).length+1);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-data')).getAttribute('value'),today);
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),future);
 await p.fill('#f-cidade','Cidade após contato QA');await saveModal(p);
 const saved=await crmState(p);
 assert.deepEqual(saved.leads.qa1,{...recorded.leads.qa1,cidade:'Cidade após contato QA',updatedAt:saved.leads.qa1.updatedAt});
 assert.deepEqual(saved.leads.qa2,before.leads.qa2);
 for(const [id,activity]of Object.entries(recorded.activity))assert.deepEqual(saved.activity[id],activity);
 assert.equal(Object.keys(saved.activity).length,Object.keys(recorded.activity).length+1);
 const added=(await atomicBatches(p)).slice(batches.length);assert.equal(added.length,2);
 const contactActivity=Object.keys(added[0]).find(k=>k.startsWith('activity/'));
 assert.deepEqual(added[0],{'leads/qa1/data':today,'leads/qa1/updatedAt':recorded.leads.qa1.updatedAt,[contactActivity]:recorded.activity[contactActivity.slice(9)]});
 assert.deepEqual(Object.keys(added[1]).filter(k=>k.startsWith('leads/')).sort(),leadEditPaths('qa1').sort());
 assert.equal(added[1]['leads/qa1/data'],today);
 assert.equal((await crmWrites(p)).length,writes.length+3+leadEditPaths('qa1').length+1);
});
scenario('conclusao de agenda pendente bloqueia editor e recupera apos sucesso ou falha sem ressuscitar data',async p=>{
 await login(p);const [past,today]=await contactDates(p);await recordDueContact(p,past);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.driver.executeScript('window.__qaHoldNextLeadWrite=true');
 try{
  await (await completionButton(p)).click();await p.alert(/contato realizado hoje será preservado/);await p.waitText('[data-complete-schedule-id="qa1"]','Concluindo...');
  await checkPendingEditor13(p);
  assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 }finally{await p.driver.executeScript('window.__qaReleaseLeadWrite?.()');}
 await waitScheduleCompleted(p);
 const completed=await crmState(p);
 assert.deepEqual(completed.leads.qa1,{...before.leads.qa1,proximoContato:'',updatedAt:completed.leads.qa1.updatedAt});
 assert.deepEqual(completed.leads.qa2,before.leads.qa2);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-data')).getAttribute('value'),today);
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),'');
 await p.fill('#f-cidade','Cidade após conclusão QA');await saveModal(p);
 const saved=await crmState(p);
 assert.deepEqual(saved.leads.qa1,{...completed.leads.qa1,cidade:'Cidade após conclusão QA',updatedAt:saved.leads.qa1.updatedAt});
 assert.deepEqual(saved.leads.qa2,before.leads.qa2);
 for(const [id,activity]of Object.entries(completed.activity))assert.deepEqual(saved.activity[id],activity);
 assert.equal(Object.keys(saved.activity).length,Object.keys(completed.activity).length+1);
 const added=(await atomicBatches(p)).slice(batches.length);assert.equal(added.length,2);
 const completeActivity=Object.keys(added[0]).find(k=>k.startsWith('activity/'));
 assert.deepEqual(added[0],{'leads/qa1/proximoContato':'','leads/qa1/updatedAt':completed.leads.qa1.updatedAt,[completeActivity]:completed.activity[completeActivity.slice(9)]});
 assert.deepEqual(Object.keys(added[1]).filter(k=>k.startsWith('leads/')).sort(),leadEditPaths('qa1').sort());
 assert.equal(added[1]['leads/qa1/proximoContato'],'');
 assert.equal((await crmWrites(p)).length,writes.length+3+leadEditPaths('qa1').length+1);
 await schedule(p,'qa1',past);const retryBefore=await crmState(p),retryWrites=await crmWrites(p),retryBatches=await atomicBatches(p);
 await p.driver.executeScript('window.__qaFailNextActivityWrite=true');
 await (await completionButton(p)).click();await p.alert(/contato realizado hoje será preservado/);await p.alert(/Não foi possível concluir o agendamento/);
 await p.driver.wait(async()=>await (await p.element('button[onclick="openModal(\'qa1\')"]')).isEnabled(),10000);
 assert.deepEqual(await crmState(p),retryBefore);assert.deepEqual(await crmWrites(p),retryWrites);assert.deepEqual(await atomicBatches(p),retryBatches);
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),past);
 await p.click('#modal-overlay button[onclick="closeModal()"]');
});


async function receivedLeadFixture15(p,completed=false){
 await login(p);const [past,today,future]=await contactDates(p);
 const patch={'leads/qa1/wa':'51999990000','leads/qa1/cidade':'Cidade original QA','leads/qa1/interesse':'Interesse QA',
  'leads/qa1/notas':'Nota original QA','leads/qa1/data':completed?today:past,'leads/qa1/proximoContato':completed?past:future,
  'leads/qa1/createdAt':10,'leads/qa1/metadataQA':{origem:'fixture isolada de edicao'}};
 const result=await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',patch);
 assert.equal(result,'ok');return {past,today,future};
}
for(const fixture of [
 {label:'contato recebido',completed:false,field:'data'},
 {label:'agenda concluida recebida',completed:true,field:'proximoContato'}
])scenario('editor antigo preserva '+fixture.label+' bloqueia sobrescrita e permite reabrir mantendo rascunho ate cancelar',async p=>{
 const {today}=await receivedLeadFixture15(p,fixture.completed),initial=await crmState(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');await p.fill('#f-cidade','Rascunho preservado QA');
 // Snapshot controlado no adaptador em memória; não representa concorrência Firebase real.
 const updates={['leads/qa1/'+fixture.field]:fixture.field==='data'?today:''};
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',updates),'ok');
 const received=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 for(let attempt=0;attempt<2;attempt++){
  await p.click('#save-lead-btn');await p.alert(/atualizado enquanto você editava.*rascunho foi mantido/);
  assert.equal(await p.driver.executeScript('return document.getElementById("modal-overlay").classList.contains("open")'),true);
  assert.equal(await (await p.element('#f-cidade')).getAttribute('value'),'Rascunho preservado QA');
  assert.equal(await (await p.element('#f-data')).getAttribute('value'),initial.leads.qa1.data);
  assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),initial.leads.qa1.proximoContato);
  assert.equal(await (await p.element('#save-lead-btn')).isEnabled(),true);
  assert.deepEqual(await crmState(p),received);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 }
 await p.click('#modal-overlay button[onclick="closeModal()"]');
 await p.click('button[onclick="openModal(\'qa1\')"]');
 assert.equal(await (await p.element('#f-data')).getAttribute('value'),received.leads.qa1.data);
 assert.equal(await (await p.element('#f-proximo')).getAttribute('value'),received.leads.qa1.proximoContato);
 await p.fill('#f-cidade','Rascunho preservado QA');await saveModal(p);
 const saved=await crmState(p);
 assert.deepEqual(saved.leads.qa1,{...received.leads.qa1,cidade:'Rascunho preservado QA',updatedAt:saved.leads.qa1.updatedAt});
 assert.deepEqual(saved.leads.qa2,received.leads.qa2);
 for(const [id,activity]of Object.entries(received.activity))assert.deepEqual(saved.activity[id],activity);
 assert.equal(Object.keys(saved.activity).length,Object.keys(received.activity).length+1);
 const added=(await atomicBatches(p)).slice(batches.length);assert.equal(added.length,1);
 assert.deepEqual(Object.keys(added[0]).filter(k=>k.startsWith('leads/')).sort(),leadEditPaths('qa1').sort());
 assert.equal(added[0]['leads/qa1/'+fixture.field],received.leads.qa1[fixture.field]);
 assert.equal((await crmWrites(p)).length,writes.length+leadEditPaths('qa1').length+1);
});
scenario('mudanca de responsavel metadados ou outro lead nao bloqueia edicao valida nem reenvia campos alheios',async p=>{
 await receivedLeadFixture15(p);await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.fill('#f-cidade','Cidade sem conflito QA');
 const updates={'leads/qa1/owner':'Equipe recebida QA','leads/qa1/metadataQA':{origem:'metadado recebido QA'},
  'leads/qa1/updatedAt':123,'leads/qa2/cidade':'Outra cidade recebida QA'};
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',updates),'ok');
 const received=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await saveModal(p);const saved=await crmState(p);
 assert.deepEqual(saved.leads.qa1,{...received.leads.qa1,cidade:'Cidade sem conflito QA',updatedAt:saved.leads.qa1.updatedAt});
 assert.deepEqual(saved.leads.qa2,received.leads.qa2);
 assert.equal(Object.keys(saved.activity).length,Object.keys(received.activity).length+1);
 const added=(await atomicBatches(p)).slice(batches.length);assert.equal(added.length,1);
 assert.equal(Object.hasOwn(added[0],'leads/qa1/owner'),false);
 assert.equal(Object.hasOwn(added[0],'leads/qa1/metadataQA'),false);
 assert.equal(Object.hasOwn(added[0],'leads/qa1/createdAt'),false);
 assert.equal((await crmWrites(p)).length,writes.length+leadEditPaths('qa1').length+1);
});


scenario('busca por cidade mostra localidade literal combina status e preserva dados',async p=>{
 await login(p);
 const city='São José QA <b id="qa-city-mark">Centro</b>';
 const prepared=await p.driver.executeAsyncScript(
  'const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',
  {'leads/qa1/cidade':city,'leads/qa2/cidade':'São José do Vale QA'});
 assert.equal(prepared,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 for(const query of ['  SAO JOSE  ','Sa\u0303o Jose\u0301']){
  await p.fill('#search',query);
  assert.deepEqual(await listedIds(p),['qa1','qa2']);
  assert.equal(await p.text('#tbody .lead-city'),city);
  assert.equal(await p.driver.executeScript('return document.getElementById("qa-city-mark")'),null);
 }
 await p.select('#filter-status','Fechado');
 assert.deepEqual(await listedIds(p),['qa2']);
 await p.waitText('#tbody .lead-city','São José do Vale QA');
 await p.fill('#search','Centro');
 assert.deepEqual(await listedIds(p),[]);
 await p.waitText('#tbody','Nenhum lead encontrado.');
 await p.select('#filter-status','Prospect');
 assert.deepEqual(await listedIds(p),['qa1']);
 await p.click('#clear-lead-filters');
 assert.deepEqual(await listedIds(p),['qa1','qa2']);
 await p.fill('#search','@bruno.qa');
 assert.deepEqual(await listedIds(p),['qa2']);
 assert.deepEqual(await crmState(p),before);
 assert.deepEqual(await crmWrites(p),writes);
 assert.deepEqual(await atomicBatches(p),batches);
});


scenario('datas legadas invalidas nao quebram a tabela nem aparecem como contatos validos',async p=>{
 await lastContactFilterFixture13(p);
 const read=()=>p.driver.executeScript(`return Object.fromEntries([...document.querySelectorAll('#tbody [data-contact-id]')].map(button=>{
  const row=button.closest('tr');
  return [button.dataset.contactId,[row.querySelector('.last-contact').textContent,row.querySelector('.days-idle').textContent]];
 }));`);
 assert.deepEqual((await read()).qa4,['—','—']);
 const prepared=await p.driver.executeAsyncScript(
  'const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',
  {'leads/qa3/data':'data legada','leads/qa5/data':20261130});
 assert.equal(prepared,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 const visible=await read();
 assert.equal(Object.keys(visible).length,8);
 for(const id of ['qa3','qa4','qa5'])assert.deepEqual(visible[id],['—','—']);
 assert.deepEqual(visible.qa1,['22/11','8d']);
 assert.deepEqual(visible.qa8,['30/11','0d']);
 await p.select('#filter-last-contact','sem');
 assert.deepEqual(await listedIds(p),['qa5','qa4','qa3']);
 await p.click('#clear-lead-filters');
 assert.deepEqual(await read(),visible);
 assert.deepEqual(await crmState(p),before);
 assert.deepEqual(await crmWrites(p),writes);
 assert.deepEqual(await atomicBatches(p),batches);
});


scenario('CRM identifica ultimo contato futuro pelo dia local sem regravar os leads',async p=>{
 await lastContactFilterFixture13(p,'2026-12-01T01:30:00Z');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.deepEqual(await idleFor(p,'qa7'),{text:'Data futura',cls:'days-badge days-warn'});
 assert.deepEqual(await idleFor(p,'qa8'),{text:'0d',cls:'days-badge days-ok'});
 await p.select('#filter-last-contact','futuro');
 assert.deepEqual(await listedIds(p),['qa7']);
 assert.match(await queueText(p),/^1 de 8 leads nesta consulta/);
 await p.select('#filter-owner','none');
 assert.deepEqual(await listedIds(p),['qa7']);
 await p.select('#filter-status','Fechado');
 assert.deepEqual(await listedIds(p),[]);
 await p.click('#clear-lead-filters');
 assert.equal(await (await p.element('#filter-last-contact')).getAttribute('value'),'');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.equal((await listedIds(p)).length,8);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 await p.waitText('.kcard[onclick="openModal(\'qa7\')"]','Data futura');
 assert.deepEqual(await crmState(p),before);
 assert.deepEqual(await crmWrites(p),writes);
 assert.deepEqual(await atomicBatches(p),batches);
});


scenario('filtro de ultimo contato recente inclui hoje e sete dias atras pelo calendario local',async p=>{
 await lastContactFilterFixture13(p,'2026-12-01T01:30:00Z');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#filter-last-contact','recente');
 assert.deepEqual(await listedIds(p),['qa8','qa6']);
 assert.match(await queueText(p),/^2 de 8 leads nesta consulta/);
 await p.fill('#search','Iara');assert.deepEqual(await listedIds(p),['qa8']);
 await p.fill('#search','Hugo');assert.deepEqual(await listedIds(p),[]);
 await p.fill('#search','');await p.select('#filter-last-contact','antigo');
 assert.deepEqual(await listedIds(p),['qa1','qa2']);
 await p.select('#filter-last-contact','recente');await p.click('#clear-lead-filters');
 assert.equal(await (await p.element('#filter-last-contact')).getAttribute('value'),'');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.equal((await listedIds(p)).length,8);
 assert.deepEqual(await crmState(p),before);
 assert.deepEqual(await crmWrites(p),writes);
 assert.deepEqual(await atomicBatches(p),batches);
});


scenario('ordena ultimos contatos do mais recente valido e combina filtros sem gravar',async p=>{
 await lastContactFilterFixture13(p,'2026-12-01T01:30:00Z');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','recente');
 const all=await listedIds(p);
 assert.deepEqual(all.slice(0,4),['qa8','qa6','qa1','qa2']);
 assert.deepEqual(all.slice(4).sort(),['qa3','qa4','qa5','qa7']);
 assert.deepEqual(await idleFor(p,'qa7'),{text:'Data futura',cls:'days-badge days-warn'});
 await p.select('#filter-last-contact','recente');
 assert.deepEqual(await listedIds(p),['qa8','qa6']);
 await p.fill('#search','Iara');
 assert.deepEqual(await listedIds(p),['qa8']);
 await p.click('#clear-lead-filters');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'recente');
 assert.deepEqual(await listedIds(p),all);
 await p.select('#order-leads','antigo');
 assert.deepEqual(await listedIds(p),['qa3','qa4','qa5','qa2','qa1','qa6','qa8','qa7']);
 assert.deepEqual(await crmState(p),before);
 assert.deepEqual(await crmWrites(p),writes);
 assert.deepEqual(await atomicBatches(p),batches);
});


scenario('busca leads por telefone de WhatsApp com ou sem formatacao e sem gravar',async p=>{
 await lastContactFilterFixture13(p);
 const changed=await p.driver.executeAsyncScript(
  'const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',
  {'leads/qa1/wa':'+55 (51) 9876-1000','leads/qa2/wa':'555198762000','leads/qa3/wa':555198763000});
 assert.equal(changed,'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.fill('#search','(51) 9876');
 assert.deepEqual((await listedIds(p)).sort(),['qa1','qa2']);
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),['qa2']);
 await p.select('#filter-status','');
 await p.fill('#search','98761000');assert.deepEqual(await listedIds(p),['qa1']);
 await p.fill('#search','+55 (51) 9876-2000');assert.deepEqual(await listedIds(p),['qa2']);
 await p.fill('#search','12');assert.deepEqual(await listedIds(p),[]);
 await p.fill('#search','telefone 9876');assert.deepEqual(await listedIds(p),[]);
 await p.fill('#search','@bruno.qa');assert.deepEqual(await listedIds(p),['qa2']);
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,8);
 assert.deepEqual(await crmState(p),before);
 assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});


scenario('agenda de amanha usa calendario local na virada de ano e combina filtros sem gravar',async p=>{
 await fixedCalendar(p,'America/Sao_Paulo','2027-01-01T01:30:00Z');await login(p,'/?qaOwners=mixed');
 await nextWeekFixture(p,['2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-01','2027-02-30',null]);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#filter-agenda','amanha');
 assert.deepEqual((await listedIds(p)).sort(),['qa3','qa5']);
 assert.equal(await queueText(p),'2 de 7 leads nesta consulta · 0 atrasados · 0 para hoje · 2 futuros · 0 sem agendamento');
 await p.fill('#search','Carla');assert.deepEqual(await listedIds(p),['qa3']);
 await contactPeriod(p,'2027-01-02','2027-01-02');assert.deepEqual(await listedIds(p),[]);
 await contactPeriod(p,'2027-01-01','2027-01-01');assert.deepEqual(await listedIds(p),['qa3']);
 await p.click('#clear-lead-filters');
 assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'');
 assert.equal((await listedIds(p)).length,7);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});

scenario('ordena nomes de leads com acentos numeros e empate e combina consulta sem gravar',async p=>{
 await lastContactFilterFixture13(p);
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',{'leads/qa1/nome':'Álvaro QA 10','leads/qa2/nome':'alvaro QA 2','leads/qa3/nome':'Alvaro QA 2'}),'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','nome');await p.fill('#search','alvaro');
 assert.deepEqual(await listedIds(p),['qa2','qa3','qa1']);
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),['qa2']);
 await p.select('#filter-status','');assert.deepEqual(await listedIds(p),['qa2','qa3','qa1']);
 await p.click('#clear-lead-filters');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'nome');
 assert.equal((await listedIds(p)).length,8);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});

async function instagramTypeFixture24(p){
 await login(p,'/?qaOwners=mixed');
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',{
  'leads/qa1/ig':12345,'leads/qa2/ig':true,'leads/qa3/ig':['legado.qa'],
  'leads/qa4/ig':{handle:'legado.qa'},'leads/qa5/ig':'@valido.qa','leads/qa6/ig':'','leads/qa7/ig':null
 }),'ok');
}
scenario('instagram legado nao textual nao interrompe tabela funil ou filtros nem altera dados',async p=>{
 await instagramTypeFixture24(p);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.equal((await listedIds(p)).length,7);
 for(const id of ['qa1','qa2','qa3','qa4','qa6','qa7']){
  assert.equal(await p.driver.executeScript('const row=document.querySelector("[data-contact-id="+JSON.stringify(arguments[0])+"]").closest("tr");return row.querySelectorAll("a.ig-link").length;',id),0);
 }
 const valid=await p.element('#tbody a.ig-link');
 assert.equal(await valid.getText(),'@valido.qa');assert.equal(await valid.getAttribute('href'),'https://instagram.com/valido.qa');
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),['qa2']);
 await p.fill('#search','Bruno');assert.deepEqual(await listedIds(p),['qa2']);
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,7);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#kanban .kcard").length'),7);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#kanban .kcard-ig").length'),1);
 const link=await p.element('#kanban .kcard-ig');
 assert.equal(await link.getText(),'@valido.qa');assert.equal(await link.getAttribute('href'),'https://instagram.com/valido.qa');
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal((await listedIds(p)).length,7);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});

scenario('instagram legado nao textual nao bloqueia cadastro edicao ou duplicata textual valida',async p=>{
 await instagramTypeFixture24(p);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.click('button[onclick="openModal()"]');
 await p.fill('#f-nome','Novo Instagram QA');await p.fill('#f-ig','@VALIDO.QA');
 await p.click('button[onclick="saveLead()"]');await p.alert(/Lead já cadastrado/);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.fill('#f-ig','@novo.instagram.qa');await p.click('button[onclick="saveLead()"]');await p.waitText('#tbody','Novo Instagram QA');
 const created=await crmState(p),entry=Object.entries(created.leads).find(([,lead])=>lead.ig==='@novo.instagram.qa');
 assert.ok(entry);const [id,lead]=entry;assert.equal(lead.nome,'Novo Instagram QA');
 assert.equal(Object.keys(created.leads).length,8);
 for(const [key,value] of Object.entries(before.leads))assert.deepEqual(created.leads[key],value);
 assert.equal(Object.keys(created.activity).length,Object.keys(before.activity).length+1);
 assert.equal((await atomicBatches(p)).length,batches.length+1);
 await p.click('button[onclick="openModal(\''+id+'\')"]');
 await p.fill('#f-cidade','Cidade revisada QA');await p.click('button[onclick="saveLead()"]');
 await p.driver.wait(async()=>(await crmState(p)).leads[id].cidade==='Cidade revisada QA',5000);
 const after=await crmState(p);assert.equal(after.leads[id].ig,'@novo.instagram.qa');assert.equal(after.leads[id].owner,lead.owner);
 for(const [key,value] of Object.entries(before.leads))assert.deepEqual(after.leads[key],value);
 assert.equal(Object.keys(after.activity).length,Object.keys(before.activity).length+2);
 assert.equal((await atomicBatches(p)).length,batches.length+2);
});

async function interestSearchFixture25(p){
 await lastContactFilterFixture13(p);
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',{
  'leads/qa1/interesse':'Resina epóxi cristal','leads/qa3/interesse':'Resina EPÓXI para madeira','leads/qa3/nome':'Epóxi QA',
  'leads/qa2/interesse':'Pigmento <img src=x> "QA" &amp;','leads/qa4/interesse':123,
  'leads/qa5/interesse':true,'leads/qa6/interesse':{produto:'Objeto QA'},'leads/qa7/interesse':null
 }),'ok');
}
scenario('busca interesse ignora acentos combina acompanhamento e preserva tipos legados',async p=>{
 await interestSearchFixture25(p);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.match(await (await p.element('#search')).getAccessibleName(),/interesse/);
 for(const query of ['  EPOXI  ','epóxi','EPÓXI']){
  await p.fill('#search',query);assert.deepEqual((await listedIds(p)).sort(),['qa1','qa3']);
 }
 await p.select('#order-leads','nome');await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');
 await p.select('#filter-agenda','hoje');await contactPeriod(p,'2026-11-30','2026-11-30');await p.select('#filter-last-contact','sem');
 assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 8 leads nesta consulta · 0 atrasados · 1 para hoje · 0 futuros · 0 sem agendamento');
 await contactPeriod(p,'2026-12-01','2026-11-30');await p.waitText('#contact-period-error','A data final do próximo contato deve ser igual ou posterior à inicial.');
 assert.deepEqual(await listedIds(p),[]);await contactPeriod(p,'2026-11-30','2026-11-30');assert.deepEqual(await listedIds(p),['qa3']);
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,8);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'nome');
 for(const query of ['pigmento','<img src=x>']){
  await p.fill('#search',query);assert.deepEqual(await listedIds(p),['qa2']);
  assert.equal(await p.driver.executeScript('return document.querySelector("#tbody tr").cells[3].textContent'),'Pigmento <img src=x> "QA" &amp;');
  assert.equal(await p.driver.executeScript('return document.querySelectorAll("#tbody img").length'),0);
 }
 for(const query of ['123','true','[object object]','Objeto QA']){await p.fill('#search',query);assert.deepEqual(await listedIds(p),[]);}
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,8);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});

scenario('busca interesse acompanha snapshot e edicao confirmada sem alterar agenda ou outros leads',async p=>{
 await interestSearchFixture25(p);await p.fill('#search','epoxi');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#kanban .kcard").length'),8);
 await p.click('button[onclick="switchTab(\'leads\')"]');assert.deepEqual((await listedIds(p)).sort(),['qa1','qa3']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.click('button[onclick="openModal(\'qa1\')"]');await p.fill('#f-interesse','Pigmento pérola <b>QA</b>');
 assert.deepEqual(await crmState(p),before);await p.click('button[onclick="saveLead()"]');
 await p.driver.wait(async()=>(await crmState(p)).leads.qa1.interesse==='Pigmento pérola <b>QA</b>',5000);
 assert.deepEqual(await listedIds(p),['qa3']);assert.equal(await (await p.element('#search')).getAttribute('value'),'epoxi');
 const after=await crmState(p);
 for(const field of ['data','proximoContato','owner','metadataQA'])assert.deepEqual(after.leads.qa1[field],before.leads.qa1[field]);
 for(const [id,lead] of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(after.leads[id],lead);
 assert.equal(Object.keys(after.activity).length,Object.keys(before.activity).length+1);assert.equal((await atomicBatches(p)).length,batches.length+1);
 const savedWrites=await crmWrites(p),savedBatches=await atomicBatches(p);
 await p.fill('#search','perola');assert.deepEqual(await listedIds(p),['qa1']);
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,8);
 assert.deepEqual(await crmState(p),after);assert.deepEqual(await crmWrites(p),savedWrites);assert.deepEqual(await atomicBatches(p),savedBatches);
});

scenario('busca notas de acompanhamento combina filtros sem converter legado ou gravar',async p=>{
 await interestSearchFixture25(p);
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',{
  'leads/qa1/notas':'Retornar orçamento na sexta',
  'leads/qa3/notas':'ORÇAMENTO <b>QA</b>',
  'leads/qa2/notas':12345,'leads/qa4/notas':true,'leads/qa5/notas':{texto:'Objeto notas QA'}
 }),'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.match(await (await p.element('#search')).getAccessibleName(),/notas/);
 for(const q of ['orcamento',' ORÇAMENTO ','ORÇAMENTO']){
  await p.fill('#search',q);assert.deepEqual((await listedIds(p)).sort(),['qa1','qa3']);
 }
 await p.select('#filter-agenda','hoje');await p.select('#filter-owner','owner:Ana Equipe QA');
 await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');
 await contactPeriod(p,'2026-11-30','2026-11-30');await p.select('#filter-last-contact','sem');
 assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 8 leads nesta consulta · 0 atrasados · 1 para hoje · 0 futuros · 0 sem agendamento');
 await p.click('#clear-lead-filters');await p.fill('#search','<b>QA</b>');assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#tbody b").length'),0);
 for(const q of ['12345','Objeto notas QA','[object object]']){await p.fill('#search',q);assert.deepEqual(await listedIds(p),[]);}
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,8);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.fill('#search','retornar');await p.click('button[onclick="openModal(\'qa1\')"]');
 await p.fill('#f-notas','Acompanhamento concluído QA');await p.click('button[onclick="saveLead()"]');
 await p.driver.wait(async()=>(await crmState(p)).leads.qa1.notas==='Acompanhamento concluído QA',5000);
 assert.deepEqual(await listedIds(p),[]);
 const after=await crmState(p);
 for(const field of ['data','proximoContato','owner','metadataQA'])assert.deepEqual(after.leads.qa1[field],before.leads.qa1[field]);
 for(const [id,lead] of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(after.leads[id],lead);
 assert.equal((await atomicBatches(p)).length,batches.length+1);
 await p.fill('#search','concluido');assert.deepEqual(await listedIds(p),['qa1']);
 assert.deepEqual(await crmState(p),after);
});

scenario('nome Z A preserva desempate combina acompanhamento e nao grava',async p=>{
 await interestSearchFixture25(p);const initial=await crmState(p);
 const fixture={qa1:{...initial.leads.qa1,nome:'Lead 2 QA'},qa2:{...initial.leads.qa2,nome:'Lead 10 QA'},qa3:{...initial.leads.qa3,nome:'Lead 10 QA'}};
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update({leads:arguments[0]}).then(()=>done("ok"),e=>done(String(e)))',fixture),'ok');
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','nome-desc');assert.deepEqual(await listedIds(p),['qa2','qa3','qa1']);
 await p.select('#order-leads','nome');assert.deepEqual(await listedIds(p),['qa1','qa2','qa3']);
 await p.select('#order-leads','nome-desc');await p.fill('#search','epoxi');
 assert.deepEqual(await listedIds(p),['qa3','qa1']);
 await p.select('#filter-agenda','hoje');await p.select('#filter-last-contact','sem');
 assert.deepEqual(await listedIds(p),['qa3']);
 await p.fill('#search','sem correspondencia');assert.deepEqual(await listedIds(p),[]);
 await p.click('#clear-lead-filters');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'nome-desc');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.deepEqual(await listedIds(p),['qa2','qa3','qa1']);
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.deepEqual(await listedIds(p),['qa2','qa3','qa1']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});

scenario('WhatsApp exige telefone formatado sem converter texto ou legado e acompanha snapshot',async p=>{
 await interestSearchFixture25(p);
 const update=async values=>assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',values),'ok');
 await update({
  'leads/qa1/wa':' +55 (11) 90000-0001 ',
  'leads/qa2/wa':'ramal 12345',
  'leads/qa3/wa':'550000000001@g.us',
  'leads/qa4/wa':12345,
  'leads/qa5/wa':true,
  'leads/qa6/wa':{numero:'5511900000006'},
  'leads/qa7/wa':' +().- ',
  'leads/qa8/wa':'55 11 90000.0008'
 });
 const links=()=>p.driver.executeScript(`return Object.fromEntries(Array.from(document.querySelectorAll("#tbody tr")).map(tr=>[tr.querySelector('button[onclick^="openModal("]').getAttribute("onclick").split("'")[1],tr.querySelector(".wa-link")?.getAttribute("href")??null]))`);
 const expected={qa1:'https://wa.me/5511900000001',qa2:null,qa3:null,qa4:null,qa5:null,qa6:null,qa7:null,qa8:'https://wa.me/5511900000008'};
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.deepEqual(await links(),expected);
 await p.select('#order-leads','nome-desc');assert.deepEqual(await links(),expected);
 await p.fill('#search','ramal');assert.deepEqual(await listedIds(p),[]);
 await p.click('#clear-lead-filters');assert.deepEqual(await links(),expected);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await update({'leads/qa2/wa':'+55 (11) 90000-0002'});
 assert.deepEqual(await links(),{...expected,qa2:'https://wa.me/5511900000002'});
 const after=await crmState(p),afterWrites=await crmWrites(p),afterBatches=await atomicBatches(p);
 assert.deepEqual(after,{...before,leads:{...before.leads,qa2:{...before.leads.qa2,wa:'+55 (11) 90000-0002'}}});
 await p.click('button[onclick="switchTab(\'kanban\')"]');await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.deepEqual(await links(),{...expected,qa2:'https://wa.me/5511900000002'});
 assert.deepEqual(await crmState(p),after);assert.deepEqual(await crmWrites(p),afterWrites);assert.deepEqual(await atomicBatches(p),afterBatches);
});

async function whatsappFilterFixture29(p){
 await interestSearchFixture25(p);
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',{
  'leads/qa1/wa':'+55 (11) 90000-0001','leads/qa2/wa':'ramal 12345',
  'leads/qa3/wa':'55 11 90000.0003','leads/qa4/wa':12345,'leads/qa5/wa':true,
  'leads/qa6/wa':{numero:'5511900000006'},'leads/qa7/wa':' +().- ','leads/qa8/wa':null
 }),'ok');
}
scenario('filtro de link WhatsApp combina acompanhamento limpa e preserva legado sem gravar',async p=>{
 await whatsappFilterFixture29(p);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.equal(await (await p.element('#filter-whatsapp')).getAttribute('aria-describedby'),'whatsapp-filter-help');
 await p.select('#filter-whatsapp','com');assert.deepEqual((await listedIds(p)).sort(),['qa1','qa3']);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#tbody .wa-link").length'),2);
 await p.select('#filter-whatsapp','sem');assert.deepEqual((await listedIds(p)).sort(),['qa2','qa4','qa5','qa6','qa7','qa8']);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#tbody .wa-link").length'),0);
 await p.select('#filter-whatsapp','com');await p.select('#order-leads','nome-desc');
 await p.fill('#search','epoxi');await p.select('#filter-owner','owner:Ana Equipe QA');
 await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');
 await p.select('#filter-agenda','hoje');await contactPeriod(p,'2026-11-30','2026-11-30');await p.select('#filter-last-contact','sem');
 assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 8 leads nesta consulta · 0 atrasados · 1 para hoje · 0 futuros · 0 sem agendamento');
 await p.select('#filter-whatsapp','sem');assert.deepEqual(await listedIds(p),[]);
 assert.equal(await queueText(p),'0 de 8 leads nesta consulta · 0 atrasados · 0 para hoje · 0 futuros · 0 sem agendamento');
 await p.click('#clear-lead-filters');
 assert.equal(await (await p.element('#filter-whatsapp')).getAttribute('value'),'');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'nome-desc');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.equal(await (await p.element('#clear-lead-filters')).isEnabled(),false);
 assert.equal((await listedIds(p)).length,8);
 await p.select('#filter-whatsapp','com');
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#kanban .kcard").length'),8);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-whatsapp')).getAttribute('value'),'com');
 assert.deepEqual((await listedIds(p)).sort(),['qa1','qa3']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
scenario('filtro WhatsApp acompanha snapshot e edicao confirmada preservando agenda e outros leads',async p=>{
 await whatsappFilterFixture29(p);await p.select('#filter-whatsapp','com');
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update({"leads/qa2/wa":"+55 (11) 90000-0002"}).then(()=>done("ok"),e=>done(String(e)))'),'ok');
 assert.deepEqual((await listedIds(p)).sort(),['qa1','qa2','qa3']);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.click('button[onclick="openModal(\'qa1\')"]');await p.fill('#f-wa','');
 assert.deepEqual(await crmState(p),before);await p.click('button[onclick="saveLead()"]');
 await p.driver.wait(async()=>(await crmState(p)).leads.qa1.wa==='',5000);
 assert.deepEqual((await listedIds(p)).sort(),['qa2','qa3']);
 assert.equal(await (await p.element('#filter-whatsapp')).getAttribute('value'),'com');
 const after=await crmState(p);
 for(const field of ['data','proximoContato','owner','metadataQA'])assert.deepEqual(after.leads.qa1[field],before.leads.qa1[field]);
 for(const [id,lead] of Object.entries(before.leads))if(id!=='qa1')assert.deepEqual(after.leads[id],lead);
 assert.equal(Object.keys(after.activity).length,Object.keys(before.activity).length+1);
 assert.equal((await atomicBatches(p)).length,batches.length+1);
 const editedWrites=(await crmWrites(p)).slice(writes.length);
 assert.deepEqual(editedWrites.filter(w=>w.path.startsWith('leads/')).map(w=>w.path),leadEditPaths('qa1'));
 assert.equal(editedWrites.filter(w=>w.path.startsWith('activity/')).length,1);
 const afterWrites=await crmWrites(p),afterBatches=await atomicBatches(p);
 await p.select('#filter-whatsapp','sem');assert.deepEqual((await listedIds(p)).sort(),['qa1','qa4','qa5','qa6','qa7','qa8']);
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,8);
 assert.deepEqual(await crmState(p),after);assert.deepEqual(await crmWrites(p),afterWrites);assert.deepEqual(await atomicBatches(p),afterBatches);
});

scenario('Instagram nao transforma URL texto ou arroba interna em link e recupera por snapshot',async p=>{
 await instagramTypeFixture24(p);
 const values={'leads/qa1/ig':'https://example.invalid/perfil','leads/qa2/ig':'nome@qa','leads/qa3/ig':'@nome com espaço','leads/qa4/ig':'...','leads/qa5/ig':' @Valido.qa_5 ','leads/qa6/ig':'@@duplicado','leads/qa7/ig':'perfil.qa_7'};
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update(arguments[0]).then(()=>done("ok"),e=>done(String(e)))',values),'ok');
 const links=()=>p.driver.executeScript('return [...document.querySelectorAll("#tbody .ig-link")].map(a=>a.getAttribute("href")).sort()');
 const expected=['https://instagram.com/Valido.qa_5','https://instagram.com/perfil.qa_7'];
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 assert.deepEqual(await links(),expected);
 await p.select('#order-leads','nome-desc');await p.click('#clear-lead-filters');
 assert.deepEqual(await links(),expected);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 assert.deepEqual(await p.driver.executeScript('return [...document.querySelectorAll("#kanban .kcard-ig")].map(a=>a.getAttribute("href")).sort()'),expected);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update({"leads/qa2/ig":"@corrigido.qa"}).then(()=>done("ok"),e=>done(String(e)))'),'ok');
 assert.deepEqual(await links(),[...expected,'https://instagram.com/corrigido.qa'].sort());
 const after=await crmState(p);
 assert.deepEqual(after,{...before,leads:{...before.leads,qa2:{...before.leads.qa2,ig:'@corrigido.qa'}}});
});


scenario('proximos trinta dias incluem hoje e vigesima nona borda combinando filtros resumo e limpeza sem gravar',async p=>{
 await ownerFixture(p);await nextWeekFixture(p,['2026-11-29','2026-11-30','2026-12-01','2026-12-29','2026-12-30','2026-11-31',null]);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','proximo');await p.select('#filter-agenda','30dias');
 assert.deepEqual(await listedIds(p),['qa2','qa3','qa4']);
 assert.equal(await queueText(p),'3 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 2 futuros · 0 sem agendamento');
 await p.select('#filter-owner','owner:Ana Equipe QA');await p.select('#filter-status','Prospect');await p.select('#filter-seg','Artesanato/Ateliê');
 await contactPeriod(p,'2026-12-01','2026-12-29');
 await p.fill('#search','  CARLA  ');assert.deepEqual(await listedIds(p),['qa3']);
 assert.equal(await queueText(p),'1 de 7 leads nesta consulta · 0 atrasados · 0 para hoje · 1 futuro · 0 sem agendamento');
 await p.select('#filter-status','Fechado');assert.deepEqual(await listedIds(p),[]);await p.waitText('#tbody','Nenhum lead encontrado.');
 await p.click('#clear-lead-filters');assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'');
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'proximo');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.deepEqual(await listedIds(p),['qa1','qa2','qa3','qa4','qa5','qa6','qa7']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
});
for(const fixture of [
 {label:'virada de ano',instant:'2027-01-01T01:30:00Z',dates:['2026-12-30','2026-12-31','2027-01-01','2027-01-29','2027-01-30','2027-02-30',null]},
 {label:'fevereiro bissexto',instant:'2028-02-28T01:30:00Z',dates:['2028-02-26','2028-02-27','2028-02-29','2028-03-27','2028-03-28','2028-02-30',null]}
])scenario('trinta dias usam hoje local em Sao Paulo na '+fixture.label+' e acompanha snapshot no funil',async p=>{
 await fixedCalendar(p,'America/Sao_Paulo',fixture.instant);await login(p,'/?qaOwners=mixed');
 await nextWeekFixture(p,fixture.dates);const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#order-leads','proximo');await p.select('#filter-agenda','30dias');
 assert.deepEqual(await listedIds(p),['qa2','qa3','qa4']);
 assert.equal(await queueText(p),'3 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 2 futuros · 0 sem agendamento');
 await p.click('button[onclick="switchTab(\'kanban\')"]');assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'30dias');assert.deepEqual(await listedIds(p),['qa2','qa3','qa4']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 await p.click('button[onclick="switchTab(\'kanban\')"]');
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1];window.firebase.database().ref().update({'leads/qa4/proximoContato':arguments[0]}).then(()=>done('ok'),e=>done(String(e)));`,fixture.dates[4]);assert.equal(result,'ok');
 const received=await crmState(p),receivedWrites=await crmWrites(p),receivedBatches=await atomicBatches(p);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'30dias');assert.deepEqual(await listedIds(p),['qa2','qa3']);
 assert.equal(await queueText(p),'2 de 7 leads nesta consulta · 0 atrasados · 1 para hoje · 1 futuro · 0 sem agendamento');
 assert.deepEqual(await crmState(p),received);assert.deepEqual(await crmWrites(p),receivedWrites);assert.deepEqual(await atomicBatches(p),receivedBatches);
});

scenario('agenda invalida separa valores informados de ausencias combina busca e acompanha snapshot sem gravar',async p=>{
 await ownerFixture(p);await nextWeekFixture(p,['2026-02-30','2026-2-3',123,false,'',null,'2026-11-30']);
 const before=await crmState(p),writes=await crmWrites(p),batches=await atomicBatches(p);
 await p.select('#filter-agenda','invalido');
 assert.deepEqual((await listedIds(p)).sort(),['qa1','qa2','qa3','qa4']);
 await p.fill('#search','CARLA');assert.deepEqual(await listedIds(p),['qa3']);
 await contactPeriod(p,'2026-11-01','2026-11-30');assert.deepEqual(await listedIds(p),[]);
 await contactPeriod(p,'','');await p.fill('#search','');
 await p.select('#order-leads','nome');await p.click('button[onclick="switchTab(\'kanban\')"]');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll(".kcard").length'),7);
 await p.click('button[onclick="switchTab(\'leads\')"]');
 assert.equal(await (await p.element('#filter-agenda')).getAttribute('value'),'invalido');
 assert.deepEqual((await listedIds(p)).sort(),['qa1','qa2','qa3','qa4']);
 assert.deepEqual(await crmState(p),before);assert.deepEqual(await crmWrites(p),writes);assert.deepEqual(await atomicBatches(p),batches);
 assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.firebase.database().ref().update({"leads/qa1/proximoContato":"2026-11-30"}).then(()=>done("ok"),e=>done(String(e)))'),'ok');
 const received=await crmState(p),receivedWrites=await crmWrites(p),receivedBatches=await atomicBatches(p);
 assert.deepEqual((await listedIds(p)).sort(),['qa2','qa3','qa4']);
 await p.click('#clear-lead-filters');assert.equal((await listedIds(p)).length,7);
 assert.equal(await (await p.element('#order-leads')).getAttribute('value'),'nome');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'search');
 assert.deepEqual(await crmState(p),received);assert.deepEqual(await crmWrites(p),receivedWrites);assert.deepEqual(await atomicBatches(p),receivedBatches);
});
