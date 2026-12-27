import express from 'express';
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import multer from 'multer';
import sharp from 'sharp';
import { rateLimit } from 'express-rate-limit';
import { inspectHtml, newBlockKey } from './cms.js';

const scrypt=promisify(scryptCallback);
const hour=60*60*1000;
const pages=[['/','Home'],['/about','About'],['/services','Services'],['/projects','Projects'],['/products','Products'],['/contact','Contact'],['/maintenance-contracts','Maintenance contracts'],['/services/chillers','Chiller repair'],['/services/compressors','Compressor overhaul'],['/services/mechanical','Installation'],['/services/controls','Controls & BMS'],['/services/mep','MEP projects']];
const allowed=new Set(pages.map(([route])=>route));
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1}});
const hash=value=>createHash('sha256').update(value).digest('hex');
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
function cookie(req){return req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('hea_admin='))?.slice(10)||'';}
function secure(req){return req.secure||process.env.SITE_URL?.startsWith('https://')===true;}
function layout(res,view,locals={}){res.set('Cache-Control','no-store');res.set('X-Robots-Tag','noindex, nofollow');res.render(view,{pages,...locals});}
export function adminRouter({db,renderBaseline}){
  const router=express.Router();
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');res.set('X-Robots-Tag','noindex, nofollow');next();});
  router.use(async(req,res,next)=>{
    if(!db) return res.status(503).send('Admin database is not configured. Set DATABASE_URL and run admin-setup.sql.');
    const token=cookie(req);
    if(!/^[a-f0-9]{64}$/.test(token)) return next();
    try {
      const rows=await db`SELECT s.user_id,s.csrf_token,u.username FROM admin_sessions s JOIN admin_users u ON u.id=s.user_id WHERE s.token_hash=${hash(token)} AND s.expires_at>now() LIMIT 1`;
      if(rows[0]){req.admin=rows[0];req.sessionToken=token;}
      next();
    } catch(err) {next(err);}
  });
  const loginLimit=rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:'draft-7',legacyHeaders:false});
  router.get('/login',(req,res)=>req.admin?res.redirect('/admin'):layout(res,'admin-login',{error:''}));
  router.post('/login',loginLimit,async(req,res,next)=>{
    try {
      const username=String(req.body.username||'').trim();
      const password=String(req.body.password||'');
      const rows=await db`SELECT id,username,password_hash FROM admin_users WHERE lower(username)=lower(${username}) AND is_active=true LIMIT 1`;
      const stored=rows[0]?.password_hash||'scrypt$00000000000000000000000000000000$'+'0'.repeat(128);
      const [,salt,expected]=stored.split('$');
      const actual=await scrypt(password,salt,64);
      if(!rows[0]||!safeEqual(actual.toString('hex'),expected)) return layout(res.status(401),'admin-login',{error:'Username or password is incorrect.'});
      const token=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex');
      await db`INSERT INTO admin_sessions(user_id,token_hash,csrf_token,expires_at) VALUES(${rows[0].id},${hash(token)},${csrf},now()+interval '12 hours')`;
      res.set('Set-Cookie',`hea_admin=${token}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=43200${secure(req)?'; Secure':''}`);
      res.redirect(303,'/admin');
    } catch(err){next(err);}
  });
  router.use((req,res,next)=>req.admin?next():res.redirect('/admin/login'));
  router.use(['/image','/add-image'],upload.single('image'));
  router.use((req,res,next)=>{
    if(req.method==='GET'||req.method==='HEAD') return next();
    if(!safeEqual(String(req.body?._csrf||''),req.admin.csrf_token)) return res.status(403).send('Invalid form token. Reload the admin page and try again.');
    next();
  });
  router.post('/logout',async(req,res,next)=>{try{await db`DELETE FROM admin_sessions WHERE token_hash=${hash(req.sessionToken)}`;res.set('Set-Cookie',`hea_admin=; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=0${secure(req)?'; Secure':''}`);res.redirect(303,'/admin/login');}catch(err){next(err);}});
  router.get('/',async(req,res,next)=>{try{
    const [[counts],recent]=await Promise.all([db`SELECT count(*)::int AS total,count(*) FILTER (WHERE created_at>=now()-interval '30 days')::int AS recent FROM hvac_inquiries`,db`SELECT request_id,organization,contact_person,service,created_at FROM hvac_inquiries ORDER BY created_at DESC LIMIT 8`]);
    const [edits]=await db`SELECT count(*)::int AS total FROM site_content`;
    layout(res,'admin-dashboard',{admin:req.admin,counts,recent,edits:edits.total});
  }catch(err){next(err);}});
  router.get('/content',async(req,res,next)=>{try{
    const route=allowed.has(req.query.page)?req.query.page:'/';
    const baseline=await renderBaseline(route);
    const {fields,sections}=inspectHtml(baseline);
    const rows=await db`SELECT page,key,type,value FROM site_content WHERE page=${route} OR page='global'`;
    const edits=new Map(rows.map(row=>[row.key,row]));
    const extra=rows.filter(row=>row.key.startsWith('add:')&&row.page!== 'global').map(row=>({key:row.key,...JSON.parse(row.value)}));
    const sectionNames=new Map(sections.map(section=>[section.key,section.label]));
    layout(res,'admin-content',{admin:req.admin,route,fields:fields.map(field=>({...field,current:edits.get(field.key)?.value??field.value,sectionLabel:field.scope==='global'?'Shared on every page':sectionNames.get(field.section)||'Page introduction'})),sections,extra,notice:req.query.saved?'Saved. Reload the public page to see the change.':''});
  }catch(err){next(err);}});
  router.post('/content',async(req,res,next)=>{try{
    const route=String(req.body.page||'');
    if(!allowed.has(route)) return res.status(400).send('Unknown page');
    const {fields}=inspectHtml(await renderBaseline(route));
    const field=fields.find(item=>item.key===req.body.key);
    if(!field||!['text','attribute'].includes(field.type)) return res.status(400).send('Unknown text field');
    const value=String(req.body.value??'').slice(0,3000);
    const page=field.scope==='global'?'global':route;
    await db`INSERT INTO site_content(page,key,type,value,updated_by) VALUES(${page},${field.key},${field.type},${value},${req.admin.user_id}) ON CONFLICT(page,key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=now()`;
    res.redirect(303,'/admin/content?page='+encodeURIComponent(route)+'&saved=1');
  }catch(err){next(err);}});
  router.post('/image',async(req,res,next)=>{try{
    const route=String(req.body.page||'');
    if(!allowed.has(route)) return res.status(400).send('Unknown page');
    const {fields}=inspectHtml(await renderBaseline(route));
    const field=fields.find(item=>item.key===req.body.key);
    if(!field||field.type!=='image'||!req.file) return res.status(400).send('Select an image field and file');
    const image=sharp(req.file.buffer,{limitInputPixels:20_000_000});
    const metadata=await image.metadata();
    if(!['jpeg','png','webp','avif'].includes(metadata.format)) return res.status(415).send('Use PNG, JPG, WebP or AVIF.');
    const data=await image.rotate().resize({width:1800,height:1800,fit:'inside',withoutEnlargement:true}).webp({quality:85}).toBuffer();
    const assetId=randomUUID();
    await db`INSERT INTO site_assets(id,mime_type,data,uploaded_by) VALUES(${assetId},'image/webp',decode(${data.toString('base64')},'base64'),${req.admin.user_id})`;
    await db`INSERT INTO site_content(page,key,type,value,updated_by) VALUES(${field.scope==='global'?'global':route},${field.key},'image',${assetId},${req.admin.user_id}) ON CONFLICT(page,key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=now()`;
    res.redirect(303,'/admin/content?page='+encodeURIComponent(route)+'&saved=1');
  }catch(err){next(err);}});
  router.post('/add-image',async(req,res,next)=>{try{
    const route=String(req.body.page||''),section=String(req.body.section||'');
    if(!allowed.has(route)||!req.file) return res.status(400).send('Select a page and image');
    const {sections}=inspectHtml(await renderBaseline(route));
    if(!sections.some(item=>item.key===section)) return res.status(400).send('Unknown section');
    const image=sharp(req.file.buffer,{limitInputPixels:20_000_000});
    const metadata=await image.metadata();
    if(!['jpeg','png','webp','avif'].includes(metadata.format)) return res.status(415).send('Use PNG, JPG, WebP or AVIF.');
    const data=await image.rotate().resize({width:1800,height:1800,fit:'inside',withoutEnlargement:true}).webp({quality:85}).toBuffer();
    const id=randomUUID();
    await db`INSERT INTO site_assets(id,mime_type,data,uploaded_by) VALUES(${id},'image/webp',decode(${data.toString('base64')},'base64'),${req.admin.user_id})`;
    const value=JSON.stringify({type:'image',section,asset:id,alt:String(req.body.alt||'').slice(0,180)});
    await db`INSERT INTO site_content(page,key,type,value,updated_by) VALUES(${route},${newBlockKey()},'block',${value},${req.admin.user_id})`;
    res.redirect(303,'/admin/content?page='+encodeURIComponent(route)+'&saved=1');
  }catch(err){next(err);}});
  router.post('/add',async(req,res,next)=>{try{
    const route=String(req.body.page||''),type=String(req.body.type||''),section=String(req.body.section||'');
    if(!allowed.has(route)||!['text','image'].includes(type)) return res.status(400).send('Invalid block');
    const {sections}=inspectHtml(await renderBaseline(route));
    if(!sections.some(item=>item.key===section)) return res.status(400).send('Unknown section');
    const value=JSON.stringify({type,section,text:String(req.body.text||'').slice(0,3000),asset:String(req.body.asset||''),alt:String(req.body.alt||'').slice(0,180)});
    await db`INSERT INTO site_content(page,key,type,value,updated_by) VALUES(${route},${newBlockKey()},'block',${value},${req.admin.user_id})`;
    res.redirect(303,'/admin/content?page='+encodeURIComponent(route)+'&saved=1');
  }catch(err){next(err);}});
  router.post('/remove',async(req,res,next)=>{try{
    const route=String(req.body.page||''),key=String(req.body.key||'');
    if(!allowed.has(route)) return res.status(400).send('Unknown page');
    await db`DELETE FROM site_content WHERE page=${route} AND key=${key} AND key LIKE 'add:%'`;
    res.redirect(303,'/admin/content?page='+encodeURIComponent(route)+'&saved=1');
  }catch(err){next(err);}});
  router.post('/field-action',async(req,res,next)=>{try{
    const route=String(req.body.page||''),key=String(req.body.key||''),action=String(req.body.action||'');
    if(!allowed.has(route)) return res.status(400).send('Unknown page');
    const {fields}=inspectHtml(await renderBaseline(route));
    const field=fields.find(item=>item.key===key);
    if(!field||!['reset','hide'].includes(action)) return res.status(400).send('Unknown field action');
    const page=field.scope==='global'?'global':route;
    if(action==='hide') {
      if(field.type!=='image') return res.status(400).send('Only images can be hidden');
      await db`INSERT INTO site_content(page,key,type,value,updated_by) VALUES(${page},${key},'image','hide',${req.admin.user_id}) ON CONFLICT(page,key) DO UPDATE SET value='hide',updated_by=excluded.updated_by,updated_at=now()`;
    } else await db`DELETE FROM site_content WHERE page=${page} AND key=${key}`;
    res.redirect(303,'/admin/content?page='+encodeURIComponent(route)+'&saved=1');
  }catch(err){next(err);}});
  router.get('/inquiries',async(req,res,next)=>{try{
    const requested=Number(req.query.page);
    const page=Number.isSafeInteger(requested)&&requested>0?requested:1;
    const limit=50,offset=(page-1)*limit;
    const [rows,[count]]=await Promise.all([db`SELECT i.*,coalesce(s.status,'new') AS admin_status,s.note FROM hvac_inquiries i LEFT JOIN admin_inquiry_state s ON s.request_id=i.request_id ORDER BY i.created_at DESC LIMIT ${limit} OFFSET ${offset}`,db`SELECT count(*)::int AS total FROM hvac_inquiries`]);
    layout(res,'admin-inquiries',{admin:req.admin,rows,page,total:count.total});
  }catch(err){next(err);}});
  router.post('/inquiries/:id',async(req,res,next)=>{try{
    const id=String(req.params.id||'');if(!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).send('Invalid inquiry');
    const status=['new','contacted','in progress','closed'].includes(req.body.status)?req.body.status:'new';
    const note=String(req.body.note||'').slice(0,3000);
    await db`INSERT INTO admin_inquiry_state(request_id,status,note,updated_by) VALUES(${id},${status},${note},${req.admin.user_id}) ON CONFLICT(request_id) DO UPDATE SET status=excluded.status,note=excluded.note,updated_by=excluded.updated_by,updated_at=now()`;
    const requested=Number(req.body.page);
    const page=Number.isSafeInteger(requested)&&requested>0?requested:1;
    res.redirect(303,'/admin/inquiries?page='+page);
  }catch(err){next(err);}});
  router.get('/settings',(req,res)=>layout(res,'admin-settings',{admin:req.admin,error:'',notice:req.query.changed?'Password updated.':'',route:''}));
  router.get('/site-settings',async(req,res,next)=>{try{
    const [row]=await db`SELECT value FROM site_content WHERE page='global' AND key='setting:phone'`;
    layout(res,'admin-site-settings',{admin:req.admin,route:'',phone:row?.value||'923202953225',notice:req.query.saved?'Contact number updated.':''});
  }catch(err){next(err);}});
  router.post('/site-settings',async(req,res,next)=>{try{
    let phone=String(req.body.phone||'').replace(/[^0-9]/g,'');
    if(phone.startsWith('0')) phone='92'+phone.slice(1);
    if(!/^92[0-9]{10}$/.test(phone)) return res.status(400).send('Enter a valid Pakistani business number.');
    await db`INSERT INTO site_content(page,key,type,value,updated_by) VALUES('global','setting:phone','text',${phone},${req.admin.user_id}) ON CONFLICT(page,key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=now()`;
    res.redirect(303,'/admin/site-settings?saved=1');
  }catch(err){next(err);}});
  router.post('/settings',async(req,res,next)=>{try{
    const current=String(req.body.current||''),replacement=String(req.body.password||'');
    const [row]=await db`SELECT password_hash FROM admin_users WHERE id=${req.admin.user_id}`;
    const [,salt,expected]=(row?.password_hash||'').split('$');
    if(!salt||!safeEqual((await scrypt(current,salt,64)).toString('hex'),expected)) return layout(res.status(400),'admin-settings',{admin:req.admin,error:'Current password is incorrect.',notice:'',route:''});
    if(replacement.length<12||replacement.length>200) return layout(res.status(400),'admin-settings',{admin:req.admin,error:'Use at least 12 characters for the new password.',notice:'',route:''});
    const newSalt=randomBytes(16).toString('hex');
    const passwordHash=`scrypt$${newSalt}$${(await scrypt(replacement,newSalt,64)).toString('hex')}`;
    await db`UPDATE admin_users SET password_hash=${passwordHash} WHERE id=${req.admin.user_id}`;
    await db`DELETE FROM admin_sessions WHERE user_id=${req.admin.user_id} AND token_hash<>${hash(req.sessionToken)}`;
    res.redirect(303,'/admin/settings?changed=1');
  }catch(err){next(err);}});
  router.use((err,req,res,_next)=>{
    console.error('Admin request failed',err);
    if(err.code==='42P01') return res.status(503).send('Admin setup is pending. Run admin-setup.sql in the Neon SQL Editor, then refresh this page.');
    res.status(err.code==='LIMIT_FILE_SIZE'?413:500).send('Admin request failed. Check the database setup and try again.');
  });
  return router;
}
