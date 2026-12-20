import { clientLogos } from './client-logos.js';
import { clients } from './content.js';
const allProjectClients={
 'Energy':clients['Industry & manufacturing'].filter(n=>n.includes('OGDCL')),
 'Healthcare':clients['Healthcare & pharmaceuticals'].filter(n=>n.includes('HOSPITAL')),
 'Pharmaceuticals':clients['Healthcare & pharmaceuticals'].filter(n=>!n.includes('HOSPITAL')),
 'Manufacturing & engineering':clients['Industry & manufacturing'].filter(n=>!n.includes('OGDCL')),
 'Hospitality':clients['Hospitality & retail'].filter(n=>/HOTEL|AVARI/.test(n)),
 'Retail':clients['Hospitality & retail'].filter(n=>!/HOTEL|AVARI/.test(n)),
 'Banking & public institutions':clients['Public institutions & banking']
};
export const projectClients=Object.fromEntries(Object.entries(allProjectClients).map(([sector,names])=>[sector,names.filter(name=>clientLogos[name])]).filter(([,names])=>names.length));
export { clientLogos };
export const innerPages = {
 about:{eyebrow:'About us · Since 1998',title:'HVAC engineering in Karachi, trusted across Pakistan since 1998.',intro:'A private limited, NTN-registered company with a 21-person team and a dedicated office and workshop in Karachi.',faq:[['Who is Hashim Engineering Associates?','Hashim Engineering Associates is a Karachi-based HVAC engineering company established in 1998, focused on commercial and industrial facilities.'],['Where are you based?','Our office and dedicated workshop are in Karachi. Work outside Karachi is arranged according to site requirements and agreed scope.'],['What types of facilities do you support?','We work with hospitals, factories, malls, hotels, offices and other commercial and industrial facilities.'],['How do we start?','Request a free site assessment and share your facility location, equipment and requirements. Our team will contact you to agree the next step.']]},
 services:{eyebrow:'Services',title:'Commercial & industrial HVAC services.',intro:'Chiller repair, annual maintenance contracts, compressor overhauls, installation and controls — from our Karachi workshop, across Pakistan.',faq:[['Can I book a repair without an AMC?','Yes. You can request a one-time assessment and repair visit. An annual maintenance contract adds scheduled preventive care, agreed breakdown support and reporting.'],['What does an AMC include?','The equipment covered, visit schedule, preventive tasks, breakdown support and reporting are customized for your facility and recorded in the agreement.'],['Are parts and refrigerant included?','The proposal states whether parts and refrigerant are included. Major replacements and work outside the agreed scope are discussed before proceeding.'],['Which brands do you service?','Our team has worked on brands including Carrier/Carlyle, York, Trane, Bitzer, Hitachi and Daikin. Share your equipment make and model so we can confirm the service scope.'],['How do I book an assessment?','Send your facility location, equipment types and count, and the fault or maintenance requirement through the assessment form or WhatsApp. We will agree the next step with you.']]},
 projects:{eyebrow:'Projects & clients',title:'Facilities that trust us with their cooling.',intro:'Current annual contracts and past client experience across energy, healthcare, pharmaceuticals, manufacturing, hospitality and retail.',faq:[]}
};
export const companyFacts=[['Legal name','Hashim Engineering Associates'],['Status','Private limited, NTN-registered'],['Established','1998'],['Team','21 team members'],['Base','Karachi office & dedicated workshop'],['Current annual contracts','2']];
export const serviceNames={chillers:'Chiller repair & maintenance',compressors:'Screw compressor overhaul & repair',mechanical:'Installation & commissioning',controls:'Controls, electrical & BMS',mep:'MEP project works','maintenance-contracts':'HVAC annual maintenance contracts (AMC)'};
