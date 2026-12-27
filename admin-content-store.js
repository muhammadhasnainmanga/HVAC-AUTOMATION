import { categories, getContent, getDefaults, refreshContent } from './content-store.js';
import sharp from 'sharp';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const collections=['projects','services','facts','photos','testimonials'];
const slugify = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80)||'service';
function insertDefaults(db,kind,rows) {
  const json=JSON.stringify(rows);
  switch(kind) {
    case 'projects': return db`INSERT INTO admin_projects(id,name,category,image_path,is_current_contract,sort_order,is_active) SELECT id,name,category,image_path,is_current_contract,sort_order,is_active FROM jsonb_populate_recordset(NULL::admin_projects,${json}::jsonb) ON CONFLICT(id) DO NOTHING`;
    case 'services': return db`INSERT INTO admin_services(id,slug,title,summary,items,detail,price_label,sort_order,is_active) SELECT id,slug,title,summary,items,detail,price_label,sort_order,is_active FROM jsonb_populate_recordset(NULL::admin_services,${json}::jsonb) ON CONFLICT(id) DO NOTHING`;
    case 'facts': return db`INSERT INTO admin_company_facts(id,label,value,sort_order,is_active) SELECT id,label,value,sort_order,is_active FROM jsonb_populate_recordset(NULL::admin_company_facts,${json}::jsonb) ON CONFLICT(id) DO NOTHING`;
    default: return null;
  }
}
export function mountContentAdmin(router,{db,layout}) {
  const entries = () => getContent();
  router.get('/site-settings',(req,res)=>layout(res,'admin-business-settings',{admin:req.admin,settings:entries().settings,notice:req.query.saved?'Changes saved.':''}));
  router.post('/site-settings',async(req,res,next)=>{
    try {
      if(!db) return res.sendStatus(503);
      const phone=String(req.body.phone||'').replace(/[^0-9]/g,'').replace(/^0/,'92');
      if(!/^92[0-9]{10}$/.test(phone)) return res.status(400).send('Enter a Pakistani business number.');
      const text=String(req.body.announcement_text||'').slice(0,240);
      await db.transaction([
        db`INSERT INTO admin_settings(key,value) VALUES('contact_number',${phone}) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now()`,
        db`INSERT INTO admin_settings(key,value) VALUES('announcement_text',${text}) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now()`,
        db`INSERT INTO admin_settings(key,value) VALUES('announcement_enabled',${req.body.announcement_enabled==='on'?'true':'false'}) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now()`
      ]);
      await refreshContent(db);
      res.redirect(303,'/admin/site-settings?saved=1');
    } catch(error) { next(error); }
  });
  // The existing admin image endpoint supplies the uploaded file.
  router.post('/image',async(req,res,next)=>{
    try {
      const kind=req.body.kind;
      if(kind==='projects') {
        if(!db) return res.sendStatus(503);
        const b=req.body, old=entries().projects.find(r=>r.id===b.id);
        const name=String(b.name||'').trim().slice(0,180);
        if(!name||!categories.includes(b.category)) return res.status(400).send('Enter a name and category.');
        let imagePath=old?.image_path||null;
        if(req.file) imagePath=await saveImage(req.file.buffer,'projects',name);
        const queries=[];
        if(entries().projects.every(r=>r.id.startsWith('00000000-'))) queries.push(insertDefaults(db,'projects',getDefaults().projects));
        queries.push(db`INSERT INTO admin_settings(key,value) VALUES('initialized:projects','true') ON CONFLICT(key) DO UPDATE SET value='true'`);
        const order=Number(b.sort_order)||0, active=b.is_active==='on', current=b.current==='on';
        queries.push(old?db`UPDATE admin_projects SET name=${name},category=${b.category},image_path=${imagePath},is_current_contract=${current},sort_order=${order},is_active=${active},updated_at=now() WHERE id=${old.id}`:db`INSERT INTO admin_projects(name,category,image_path,is_current_contract,sort_order,is_active) VALUES(${name},${b.category},${imagePath},${current},${order},${active})`);
        try { await db.transaction(queries); }
        catch(error) { if(req.file) await removeUpload(imagePath); throw error; }
        if(req.file) await removeUpload(old?.image_path);
        await refreshContent(db);
        return res.redirect(303,'/admin/manage/projects?saved=1');
      }
      if(kind==='photos'&&db&&!req.file) {
        const old=entries().photos.find(r=>r.id===req.body.id);
        if(!old) return res.status(400).send('Choose an image.');
        await db`UPDATE admin_photos SET caption=${String(req.body.caption||'').slice(0,500)},sort_order=${Number(req.body.sort_order)||0},is_active=${req.body.is_active==='on'},updated_at=now() WHERE id=${old.id}`;
        await refreshContent(db);
        return res.redirect(303,'/admin/manage/photos?saved=1');
      }
      if(!db||kind!=='photos'||!req.file) return res.status(400).send('Choose an image.');
      const old=entries().photos.find(r=>r.id===req.body.id);
      const folder='photos';
      const filename=slugify(String(req.body.name||old?.name||folder))+'-'+randomUUID()+'.webp';
      const relative='/uploads/'+folder+'/'+filename;
      const directory=path.resolve('public/uploads',folder);
      const image=await convertImage(req.file.buffer);
      await mkdir(directory,{recursive:true});
      await writeFile(path.join(directory,filename),image);
      try {
        if(kind==='photos') {
          const caption=String(req.body.caption||'').slice(0,500), order=Number(req.body.sort_order)||0;
          if(old) await db`UPDATE admin_photos SET image_path=${relative},caption=${caption},sort_order=${order},is_active=${req.body.is_active==='on'},updated_at=now() WHERE id=${old.id}`;
          else await db`INSERT INTO admin_photos(image_path,caption,sort_order,is_active) VALUES(${relative},${caption},${order},${req.body.is_active==='on'})`;
        }
      } catch(error) { await unlink(path.join(directory,filename)).catch(()=>{}); throw error; }
      await removeUpload(old?.image_path);
      await refreshContent(db);
      res.redirect(303,'/admin/manage/'+kind+'?saved=1');
    } catch(error) { next(error); }
  });
  router.get('/manage/:kind', (req,res) => {
    const kind=req.params.kind;
    if(!collections.includes(kind)&&kind!=='about') return res.sendStatus(404);
    const rows=entries()[kind];
    const editing=req.query.edit?rows?.find(r=>r.id===req.query.edit):null;
    layout(res,'admin-manage',{admin:req.admin,kind,rows,editing,story:entries().story,categories,notice:req.query.saved?'Changes saved.':''});
  });
  router.post('/manage/:kind',async(req,res,next)=>{
    try {
      const kind=req.params.kind;
      if(!db||(!collections.includes(kind)&&kind!=='about')) return res.sendStatus(503);
      const b=req.body;
      if(kind==='about') {
        await db`INSERT INTO admin_about(key,value) VALUES('our_story',${String(b.story||'').slice(0,20000)}) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now()`;
      } else {
        const old=entries()[kind].find(r=>r.id===b.id);
        const order=Number.isInteger(Number(b.sort_order))?Number(b.sort_order):0;
        const active=b.is_active==='on';
        const name=String(b.name||'').trim().slice(0,180);
        const title=String(b.title||'').trim().slice(0,180);
        const label=String(b.label||'').trim().slice(0,180);
        const value=String(b.value||'').trim().slice(0,500);
        if(b.action!=='delete'&&((kind==='projects'&&(!name||!categories.includes(b.category)))||(kind==='services'&&!title)||(kind==='facts'&&(!label||!value))||(kind==='testimonials'&&(!name||!b.quote)))) return res.status(400).send('Complete the required fields.');
        const queries=[];
        if(!entries().settings['initialized:'+kind] && entries()[kind].every(r=>r.id.startsWith('00000000-'))) {
          const seed=insertDefaults(db,kind,getDefaults()[kind]);
          if(seed) queries.push(seed);
        }
        queries.push(db`INSERT INTO admin_settings(key,value) VALUES(${'initialized:'+kind},'true') ON CONFLICT(key) DO UPDATE SET value='true',updated_at=now()`);
        if(b.action==='delete') {
          if(!old) return res.sendStatus(404);
          queries.push(...deleteRow(db,kind,old.id));
        } else {
          const id=old?.id||null;
          switch(kind) {
            case 'projects':
              queries.push(id?db`UPDATE admin_projects SET name=${name},category=${b.category},is_current_contract=${b.current==='on'},sort_order=${order},is_active=${active},updated_at=now() WHERE id=${id}`:db`INSERT INTO admin_projects(name,category,is_current_contract,sort_order,is_active) VALUES(${name},${b.category},${b.current==='on'},${order},${active})`); break;
            case 'services': {
              const items=JSON.stringify(String(b.items||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean));
              const summary=String(b.summary||'').slice(0,1000), detail=String(b.detail||'').slice(0,10000), price=String(b.price_label||'').slice(0,180);
              const base=slugify(title);
              let slug=base, suffix=2;
              while(entries().services.some(s=>s.slug===slug)) slug=base+'-'+suffix++;
              queries.push(id?db`UPDATE admin_services SET title=${title},summary=${summary},items=${items}::jsonb,detail=${detail},price_label=${price},sort_order=${order},is_active=${active},updated_at=now() WHERE id=${id}`:db`INSERT INTO admin_services(slug,title,summary,items,detail,price_label,sort_order,is_active) VALUES(${slug},${title},${summary},${items}::jsonb,${detail},${price},${order},${active})`); break;
            }
            case 'facts': queries.push(id?db`UPDATE admin_company_facts SET label=${label},value=${value},sort_order=${order},is_active=${active} WHERE id=${id}`:db`INSERT INTO admin_company_facts(label,value,sort_order,is_active) VALUES(${label},${value},${order},${active})`); break;
            case 'testimonials': queries.push(id?db`UPDATE admin_testimonials SET quote=${String(b.quote).slice(0,4000)},author=${name},sort_order=${order},is_active=${active} WHERE id=${id}`:db`INSERT INTO admin_testimonials(quote,author,sort_order,is_active) VALUES(${String(b.quote).slice(0,4000)},${name},${order},${active})`); break;
            case 'photos': if(!id) return res.status(400).send('A photo is required.'); else queries.push(db`UPDATE admin_photos SET caption=${String(b.caption||'').slice(0,500)},sort_order=${order},is_active=${active} WHERE id=${id}`); break;
          }
        }
        await db.transaction(queries);
        if(b.action==='delete') await removeUpload(old?.image_path);
      }
      await refreshContent(db);
      res.redirect(303,'/admin/manage/'+kind+'?saved=1');
    } catch(error) { next(error); }
  });
}
async function saveImage(buffer,folder,name) {
  const filename=slugify(name)+'-'+randomUUID()+'.webp';
  const directory=path.resolve('public/uploads',folder);
  const image=await convertImage(buffer);
  await mkdir(directory,{recursive:true});
  await writeFile(path.join(directory,filename),image);
  return '/uploads/'+folder+'/'+filename;
}
async function convertImage(buffer) {
  const image=sharp(buffer,{limitInputPixels:20_000_000});
  const {format}=await image.metadata();
  if(!['jpeg','png','webp'].includes(format)) throw new Error('Use a JPG, PNG or WebP image.');
  return image.rotate().resize({width:1600,withoutEnlargement:true}).webp({quality:85}).toBuffer();
}
async function removeUpload(imagePath) {
  if(typeof imagePath!=='string'||!/^\/uploads\/(projects|photos|services)\/[a-z0-9-]+\.webp$/.test(imagePath)) return;
  await unlink(path.resolve('public',imagePath.slice(1))).catch(()=>{});
}
function deleteRow(db,kind,id) {
  switch(kind) {
    case 'projects': return [db`DELETE FROM admin_projects WHERE id=${id}`];
    case 'services': return [db`DELETE FROM admin_services WHERE id=${id}`];
    case 'facts': return [db`DELETE FROM admin_company_facts WHERE id=${id}`];
    case 'photos': return [db`DELETE FROM admin_photos WHERE id=${id}`];
    case 'testimonials': return [db`DELETE FROM admin_testimonials WHERE id=${id}`];
  }
}
