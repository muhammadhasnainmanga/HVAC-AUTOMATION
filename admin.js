import express from 'express';
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import multer from 'multer';
import sharp from 'sharp';
import { rateLimit } from 'express-rate-limit';
import { mountContentAdmin } from './admin-content-store.js';
import { getContent } from './content-store.js';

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
    layout(res,'admin-dashboard',{admin:req.admin,counts,recent,edits:getContent().projects.length+getContent().services.length});
  }catch(err){next(err);}});
  mountContentAdmin(router,{db,layout});
  router.get('/inquiries',async(req,res,next)=>{try{
    const requested=Number(req.query.page);
    const page=Number.isSafeInteger(requested)&&requested>0?requested:1;
    const limit=50,offset=(page-1)*limit;
    const [rows,[count]]=await Promise.all([db`SELECT i.*,coalesce(s.status,'new') AS admin_status,s.note FROM hvac_inquiries i LEFT JOIN admin_inquiry_state s ON s.request_id=i.request_id ORDER BY i.created_at DESC LIMIT ${limit} OFFSET ${offset}`,db`SELECT count(*)::int AS total FROM hvac_inquiries`]);
    layout(res,'admin-inquiries',{admin:req.admin,rows,page,total:count.total});
  }catch(err){next(err);}});
  router.post('/inquiries/:id',async(req,res,next)=>{try{
    const id=String(req.params.id||'');if(!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).send('Invalid inquiry');
    const status=['new','contacted','visit scheduled','quoted','won','lost'].includes(req.body.status)?req.body.status:'new';
    const note=String(req.body.note||'').slice(0,3000);
    await db`INSERT INTO admin_inquiry_state(request_id,status,note,updated_by) VALUES(${id},${status},${note},${req.admin.user_id}) ON CONFLICT(request_id) DO UPDATE SET status=excluded.status,note=excluded.note,updated_by=excluded.updated_by,updated_at=now()`;
    const requested=Number(req.body.page);
    const page=Number.isSafeInteger(requested)&&requested>0?requested:1;
    res.redirect(303,'/admin/inquiries?page='+page);
  }catch(err){next(err);}});
  router.get('/settings',(req,res)=>layout(res,'admin-settings',{admin:req.admin,error:'',notice:req.query.changed?'Password updated.':'',route:''}));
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
