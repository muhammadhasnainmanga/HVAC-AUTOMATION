import { services } from './content.js';
import { companyFacts, serviceNames, projectClients, clientLogos } from './inner-content.js';

export const categories = ['Public institutions & banking','Healthcare','Hospitality','Retail','Manufacturing','Energy','Education','Pharmaceuticals'];
const story = [
  'Hashim Engineering Associates is a commercial and industrial HVAC engineering company established in Karachi in 1998. Our Karachi head office and dedicated workshop support facility teams that need cooling systems maintained, repaired and ready for operation across Pakistan.',
  'Our 21-person team coordinates workshop and site work around each facility’s equipment and requirements. We agree responsibilities before work begins, maintain service records and help facility teams plan the next steps for their cooling systems.',
  'For facilities beyond Karachi, our team coordinates work according to the site location and agreed scope. We work with facility teams to understand equipment condition, operating needs and maintenance priorities, giving them a clear basis for planning visits and reviewing completed work.'
].join('\n\n');
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const projectDefaults = [
  ['K-Electric','Energy','/assets/images/clients/ke.webp',true],
  ['Shell Pakistan','Energy','/assets/images/clients/shell.png',true],
  ['Aga Khan University','Healthcare','/assets/images/clients/aku.gif',false],
  ['LuckyOne Mall','Retail','/assets/images/clients/lucky.webp',false],
  ['Procter & Gamble','Manufacturing','/assets/images/clients/pg.svg',false]
];
for (const [group,names] of Object.entries(projectClients)) {
  const category = ({'Banking & public institutions':'Public institutions & banking','Manufacturing & engineering':'Manufacturing'})[group] || group;
  for (const name of names) {
    if (!projectDefaults.some(p=>p[0].toUpperCase()===name.toUpperCase()) && categories.includes(category))
      projectDefaults.push([name,category,clientLogos[name]?'/assets/client-logos/'+clientLogos[name]+'.png':null,false]);
  }
}
const defaults = {
  projects:projectDefaults.map(([name,category,image_path,is_current_contract],i)=>({id:id(i+1),name,category,image_path,is_current_contract,sort_order:i,is_active:true})),
  services:services.map((s,i)=>({id:id(i+1),slug:s.slug,title:serviceNames[s.slug]||s.title,summary:s.summary,items:s.items,detail:s.detail,price_label:s.slug==='maintenance-contracts'?'Annual contract':null,sort_order:i,is_active:true})),
  facts:[['Established','1998'],['Team members','21'],['Office & workshop','Karachi'],['Locations worked in','10'],...companyFacts.filter(([label])=>['Legal name','Status'].includes(label))].map(([label,value],i)=>({id:id(i+1),label,value,sort_order:i,is_active:true})),
  photos:[],testimonials:[],story,settings:{contact_number:'923202953225',announcement_text:'',announcement_enabled:'false'}
};
let current = structuredClone(defaults);
export const getContent = () => current;
export const getDefaults = () => structuredClone(defaults);
export async function refreshContent(db) {
  if (!db) { current=getDefaults(); return; }
  try {
    const [projects,serviceRows,facts,photos,testimonials,about,settings] = await Promise.all([
      db`SELECT * FROM admin_projects ORDER BY sort_order,created_at,id`,
      db`SELECT * FROM admin_services ORDER BY sort_order,created_at,id`,
      db`SELECT * FROM admin_company_facts ORDER BY sort_order,id`,
      db`SELECT * FROM admin_photos ORDER BY sort_order,created_at,id`,
      db`SELECT * FROM admin_testimonials ORDER BY sort_order,created_at,id`,
      db`SELECT * FROM admin_about`,db`SELECT * FROM admin_settings`
    ]);
    const settingsMap=Object.fromEntries(settings.map(r=>[r.key,r.value]));
    const choose=(key,rows)=>rows.length||settingsMap['initialized:'+key]==='true'?rows:structuredClone(defaults[key]);
    current={projects:choose('projects',projects),services:choose('services',serviceRows),facts:choose('facts',facts),
      photos,testimonials,story:about.find(r=>r.key==='our_story')?.value??defaults.story,
      settings:{...defaults.settings,...settingsMap}};
  } catch (error) {
    console.error('Editable content could not be loaded:',error.message);
    current=getDefaults();
  }
}
