import express from 'express';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { mountContentAdmin } from './admin-content-store.js';
import { getContent } from './content-store.js';

const pages=[['/','Home'],['/about','About'],['/services','Services'],['/projects','Projects'],['/products','Products'],['/contact','Contact'],['/maintenance-contracts','Maintenance contracts'],['/services/chillers','Chiller repair'],['/services/compressors','Compressor overhaul'],['/services/mechanical','Installation'],['/services/controls','Controls & BMS'],['/services/mep','MEP projects']];
const allowed=new Set(pages.map(([route])=>route));
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1}});
const hash=value=>createHash('sha256').update(value).digest('hex');
function cookie(req){return req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('hea_admin='))?.slice(10)||'';}
function csrfCookie(req){return req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('hea_admin_csrf='))?.slice(15)||'';}
function sameToken(a,b){return typeof a==='string'&&typeof b==='string'&&/^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
function secure(req){return req.secure||process.env.SITE_URL?.startsWith('https://')===true;}
function layout(res,view,locals={}){res.set('Cache-Control','no-store');res.set('X-Robots-Tag','noindex, nofollow');res.render(view,{pages,...locals});}
export function adminRouter({db,renderBaseline}){
  const router=express.Router();
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');res.set('X-Robots-Tag','noindex, nofollow');next();});
  router.use(async(req,res,next)=>{
    if(!db) return res.status(503).send('Admin database is not configured. Set DATABASE_URL and run admin-setup.sql.');
    try {
      let csrf=csrfCookie(req);
      if(!/^[a-f0-9]{64}$/.test(csrf)){
        csrf=randomBytes(32).toString('hex');
        res.append('Set-Cookie',`hea_admin_csrf=${csrf}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=43200${secure(req)?'; Secure':''}`);
      }
      req.admin={user_id:null,username:'Admin',csrf_token:csrf};
      next();
    } catch(err) {next(err);}
  });
  router.get('/login',(_req,res)=>res.redirect('/admin'));
  router.post('/login',(_req,res)=>res.redirect(303,'/admin'));
  router.use(['/image','/add-image'],upload.single('image'));
  router.use((req,res,next)=>{
    if(req.method==='GET'||req.method==='HEAD') return next();
    if(!sameToken(String(req.body?._csrf||''),csrfCookie(req))) return res.status(403).send('Invalid form token. Reload the admin page and try again.');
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
  router.get('/settings',(_req,res)=>res.redirect('/admin'));
  router.post('/settings',(_req,res)=>res.redirect(303,'/admin'));
  router.use((err,req,res,_next)=>{
    console.error('Admin request failed',err);
    if(err.code==='42P01') return res.status(503).send('Admin setup is pending. Run admin-setup.sql in the Neon SQL Editor, then refresh this page.');
    res.status(err.code==='LIMIT_FILE_SIZE'?413:500).send('Admin request failed. Check the database setup and try again.');
  });
  return router;
}
