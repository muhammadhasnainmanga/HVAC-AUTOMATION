import express from "express";
import { rateLimit } from "express-rate-limit";
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as content from "./content.js";
import { detailFaqs } from "./detail-faqs.js";
import { pakistanPath } from "./pakistan-map-path.js";
import { innerPages, companyFacts, serviceNames, projectClients, clientLogos } from "./inner-content.js";
import { adminRouter } from "./admin.js";
import { getContent, refreshContent } from "./content-store.js";
import * as cheerio from "cheerio";

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable("x-powered-by");
app.set("view engine", "ejs");
app.set("views", path.join(root, "views"));
const site = process.env.SITE_URL ? new URL(process.env.SITE_URL).origin : "";
const db = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
const pages = {
  "/": ["HVAC Maintenance & Chiller Repair in Karachi", "Facility-wide HVAC maintenance, chiller service and compressor support from Hashim Engineering Associates, based in Karachi since 1998.", "home"],
  "/services": ["Commercial HVAC Services & Annual Maintenance", "Explore chiller maintenance, compressor overhauls, commercial HVAC installation, electrical controls and MEP project capabilities.", "services"],
  "/maintenance-contracts": ["HVAC Annual Maintenance Contracts & SLAs in Pakistan", "Compare facility maintenance plans, equipment coverage, breakdown support and service levels. Request a customized HVAC proposal.", "contracts"],
  "/projects": ["HVAC Clients & Project Experience in Pakistan", "Explore current annual maintenance clients and past project experience across Pakistani hospitals, factories, offices and retailers.", "projects"],
  "/equipment": ["HVAC Equipment, Compressor Brands & Refrigeration Oils", "Browse the chiller and compressor brands handled by our team and the refrigeration oils available for supply.", "equipment"],
  "/about": ["About Hashim Engineering Associates", "Meet the Karachi HVAC engineering company established in 1998, with a dedicated workshop and 21 employees.", "about"],
  "/contact": ["Schedule an HVAC Visit or Request a Quote", "Tell our Karachi engineering team about your HVAC equipment, maintenance requirements and site location.", "contact"]
};
delete pages["/maintenance-contracts"];
delete pages["/equipment"];
pages['/about'][0]='About Hashim Engineering Associates | HVAC Company in Karachi Since 1998';
pages['/services'][0]='HVAC Services in Karachi | Chiller Repair, AMC & Compressor Overhaul';
pages['/projects'][0]='Clients & Projects | Hashim Engineering Associates';
for(const name of ['about','services','projects']) app.get('/'+name+'.md',(_req,res)=>markdownPage('/'+name,res));
for(const [slug,entries] of Object.entries(detailFaqs)){
 const url=slug==="contact"?"/contact":slug==="maintenance-contracts"?"/maintenance-contracts":"/services/"+slug;
 app.get(url+".md",(_req,res)=>markdownPage(url,res));
}
app.get('/llms.txt',(_req,res)=>{
  const services=getContent().services.filter(s=>s.is_active);
  res.type('text/plain').send('# Hashim Engineering Associates\n\nCommercial and industrial HVAC engineering in Pakistan.\n\n- [About](/about.md): Company identity and facts.\n- [Services](/services.md): HVAC services.\n- [Projects](/projects.md): Client experience.\n'+services.map(s=>'- ['+s.title+'](/services/'+s.slug+'): '+s.summary).join('\n'));
});
pages["/products"] = ["Compressors, Spare Parts & Refrigeration Oils", "Explore compressor supply, spare parts and refrigeration oil brands from Hashim Engineering Associates.", "products"];
app.get("/maintenance-contracts",(_req,res)=>res.redirect(301,"/services/maintenance-contracts"));
app.get("/equipment", (_req,res)=>res.redirect(301,"/products"));
app.use((req,res,next) => {
  res.set("X-Content-Type-Options","nosniff");
  res.set("Referrer-Policy","strict-origin-when-cross-origin");
  next();
});
app.use("/assets", express.static(path.join(root, "public")));
app.use("/uploads", express.static(path.join(root, "public", "uploads")));
for (const font of ["barlow", "barlow-condensed", "ibm-plex-mono", "instrument-sans", "archivo", "inter"]) {
  app.use("/fonts/" + font, express.static(path.join(root, "node_modules/@fontsource", font, "files")));
}
app.use("/icons", express.static(path.join(root, "node_modules/lucide-static/icons")));
app.use("/vendor/lenis", express.static(path.join(root, "node_modules/lenis/dist")));
app.use(express.urlencoded({extended:false, limit:"16kb", parameterLimit:40}));
const blank = () => ({requestId:randomUUID(),equipment:[]});
function pageLocals(route,extra={}) {
  const data=getContent();
  const services=data.services.filter(s=>s.is_active).map(s=>({...s,icon:({chillers:'snowflake',compressors:'cog',mechanical:'fan',controls:'circuit-board',mep:'wrench','maintenance-contracts':'clipboard-check'})[s.slug]||'wrench',url:'/services/'+s.slug}));
  const service=services.find(s=>s.url===route);
  const [title,description,view]=service?[(serviceNames[service.slug]||service.title)+' in Pakistan | Hashim Engineering Associates',service.summary,'detail']:pages[route]||["Page not found", "Find your way back to our HVAC services.", "missing"];
  const projects=data.projects.filter(p=>p.is_active);
  const projectClients=Object.fromEntries([...new Set(projects.filter(p=>!p.is_current_contract).map(p=>p.category))].map(c=>[c,projects.filter(p=>!p.is_current_contract&&p.category===c).map(p=>p.name)]));
  return {...content,services,detailFaqs,pakistanPath,innerPages,companyFacts:data.facts.filter(f=>f.is_active).map(f=>[f.label,f.value]),
    serviceNames:{...serviceNames,...Object.fromEntries(services.map(s=>[s.slug,s.title]))},projectClients,clientLogos,
    projects,photos:data.photos.filter(p=>p.is_active),testimonials:data.testimonials.filter(t=>t.is_active),storyParagraphs:data.story.split(/\n\s*\n/).filter(Boolean),
    facts:data.facts.filter(f=>f.is_active),settings:data.settings,phone:data.settings.contact_number,
    title,description,view,route,site,service,values:blank(),errors:[],sent:false,...extra};
}
function renderBaseline(route) {
  return new Promise((resolve,reject)=>app.render('page',pageLocals(route),(err,html)=>err?reject(err):resolve(html)));
}
async function markdownPage(route,res) {
  try {
    if(route==='/maintenance-contracts') route='/services/maintenance-contracts';
    if(route.startsWith('/services/')&&!getContent().services.some(s=>s.is_active&&'/services/'+s.slug===route)) return res.sendStatus(404);
    let html=await renderBaseline(route);
    const $=cheerio.load(html);
    const lines=['# '+$('main h1').first().text().replace(/\s+/g,' ').trim(),''];
    $('main h1,main h2,main h3,main p,main li,main summary,.faqs summary,.faqs details p').each((_,element)=>{
      const value=$(element).text().replace(/\s+/g,' ').trim();
      if(!value) return;
      if(element.name==='h1') return;
      const prefix=element.name==='h2'?'## ':element.name==='h3'?'### ':element.name==='li'?'- ':element.name==='summary'?'#### ':'';
      lines.push(prefix+value,'');
    });
    lines.push('Request a free site assessment: /contact');
    res.type('text/markdown').send(lines.join('\n'));
  } catch(error) {console.error('Markdown rendering failed',error);res.sendStatus(500);}
}
function page(req,res,route,extra={}) {
  res.render('page',pageLocals(route,extra));
}
app.use('/admin',adminRouter({db,renderBaseline}));
app.get("/robots.txt", (_req,res) => res.type("text/plain").send(
  ["User-agent: *","Allow: /","Disallow: /admin","","User-agent: OAI-SearchBot","Allow: /","Disallow: /admin","","User-agent: PerplexityBot","Allow: /","Disallow: /admin","","User-agent: Claude-SearchBot","Allow: /","Disallow: /admin","",...(site?["Sitemap: "+site+"/sitemap.xml",""]:[])].join("\n")));
app.get("/sitemap.xml", async(req,res) => {
  const origin = site || req.protocol+"://"+req.get("host");
  const escapeXml = value => value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const modified=[statSync(path.join(root,"content.js")).mtime.toISOString().slice(0,10),
    ...getContent().services.map(s=>s.updated_at?new Date(s.updated_at).toISOString().slice(0,10):'')].sort().at(-1);
  const urls=[...Object.keys(pages),...getContent().services.filter(s=>s.is_active).map(s=>'/services/'+s.slug),"/about.md","/services.md","/projects.md",...Object.keys(detailFaqs).filter(s=>s==='contact').map(()=>'/contact.md')];
  res.type("application/xml").send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(url=>"<url><loc>"+escapeXml(origin+url)+"</loc><lastmod>"+modified+"</lastmod></url>").join("")+"</urlset>");
});
for (const route of Object.keys(pages)) app.get(route,(req,res) => {
  const values = blank();
  values.plan = content.plans.includes(req.query.plan) ? req.query.plan : "";
  values.requirements = req.query.visit === "repair" ? "I would like a one-time repair visit. " : req.query.visit === "contract" ? "I would like to discuss a maintenance contract. " : "";
  if (["Compressors", "Compressor spare parts", "Refrigeration oils"].includes(req.query.supply)) values.requirements = "I would like to inquire about " + req.query.supply.toLowerCase() + ". ";
  values.topic = getContent().services.some(s=>s.is_active&&s.title===req.query.topic) ? req.query.topic : "";
  page(req,res,route,{values});
});
app.get('/services/:slug',(req,res)=>{
  const slug=req.params.slug;
  if(slug.endsWith('.md')) {
    const base=slug.slice(0,-3);
    if(!getContent().services.some(s=>s.is_active&&s.slug===base)) return res.sendStatus(404);
    return markdownPage('/services/'+base,res);
  }
  if(!getContent().services.some(s=>s.is_active&&s.slug===slug)) return page(req,res.status(404),"");
  return page(req,res,'/services/'+slug);
});
app.get("/contact/received",(req,res)=>{ res.set("X-Robots-Tag","noindex"); page(req,res,"/contact",{sent:true}); });
const limiter = rateLimit({windowMs:15*60*1000, limit:20, standardHeaders:"draft-7", legacyHeaders:false,
  handler:(req,res)=>page(req,res.status(429),"/contact",{values:readForm(req.body), errors:["Too many attempts. Please try again in 15 minutes."]})});
const limits = {organization:160,person:120,facility:80,units:7,location:180,phone:40,email:254,requirements:4000,plan:30,topic:100,requestId:36};
function readForm(body={}) {
  const values = Object.fromEntries(Object.keys(limits).map(key => [key,typeof body[key]==="string" ? body[key].trim() : ""]));
  values.equipment = [...new Set([body.equipment ?? []].flat())].filter(x=>content.equipment.includes(x));
  return values;
}
app.post("/contact",limiter,async(req,res)=>{
  const v=readForm(req.body), errors=[];
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.requestId)) v.requestId=randomUUID();
  if ([v.organization,v.person,v.location,v.requirements].some(s=>!s)) errors.push("Enter your organization, contact person, site location and requirements.");
  if (!content.facilities.includes(v.facility)) errors.push("Choose a facility type.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) errors.push("Enter a valid contact email.");
  if (!/^[\d+() .-]+$/.test(v.phone) || v.phone.replace(/\D/g,"").length<7) errors.push("Enter a valid phone number including the area code.");
  if (v.units && (!/^\d+$/.test(v.units) || Number(v.units)<1 || Number(v.units)>1000000)) errors.push("Enter an equipment count between 1 and 1,000,000.");
  if (Object.entries(limits).some(([k,max])=>v[k].length>max)) errors.push("One or more entries exceed the field length limit.");
  if (v.plan && !content.plans.includes(v.plan)) errors.push("Choose a listed maintenance plan.");
  if (v.topic && !content.services.some(s=>s.title===v.topic)) errors.push("Choose a listed service.");
  if (errors.length) return page(req,res.status(422),"/contact",{values:v,errors});
  try {
    if (!db) throw new Error("unconfigured");
    await db`INSERT INTO public.hvac_inquiries
      (request_id, organization, contact_person, facility_type, unit_count, equipment_types, location, phone, email, requirements, plan, service)
      VALUES (${v.requestId}, ${v.organization}, ${v.person}, ${v.facility}, ${v.units ? Number(v.units) : null}, ${v.equipment}, ${v.location}, ${v.phone}, ${v.email}, ${v.requirements}, ${v.plan||null}, ${v.topic||null})
      ON CONFLICT (request_id) DO NOTHING`;
    res.redirect(303,"/contact/received");
  } catch {
    page(req,res.status(503),"/contact",{values:v,errors:["We couldn’t save your inquiry. Your details are still below. Please try again later."]});
  }
});
app.use((req,res)=>page(req,res.status(404),""));
await refreshContent(db);
app.listen(Number(process.env.PORT||3000),()=>console.log("Hashim Engineering site listening on port",process.env.PORT||3000));

