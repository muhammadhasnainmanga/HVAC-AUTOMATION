import * as cheerio from 'cheerio';
import { randomUUID } from 'node:crypto';

const editable = 'h1,h2,h3,p,summary,li,small,a,span,button,label,th,td,figcaption,strong,em';
function pathFor(node) {
  const parts=[];
  while(node?.type==='tag' && node.name!=='html') {
    const siblings=node.parent?.children?.filter(child=>child.type==='tag'&&child.name===node.name)||[];
    parts.unshift(`${node.name}:${siblings.indexOf(node)+1}`);
    node=node.parent;
  }
  return parts.join('/');
}
function sectionFor($,node) {
  const section=$(node).closest('section,footer,header,main');
  return section.length ? pathFor(section[0]) : 'body';
}
export function inspectHtml(html) {
  const $=cheerio.load(html,{decodeEntities:false});
  const fields=[];
  $(editable).each((_,element)=>{
    if($(element).closest('script,style,svg,noscript').length) return;
    let index=0;
    for(const child of element.children||[]) {
      if(child.type!=='text'||!child.data.trim()) continue;
      const text=child.data.trim();
      if(/^[→↗↓×+−✓/|·]+$/.test(text)) continue;
      const scope=$(element).closest('header,footer').length?'global':'page';
      fields.push({key:`text:${pathFor(element)}:${index}`,type:'text',value:text,scope,section:sectionFor($,element),node:child});
      index++;
    }
  });
  $('img,svg[role="img"]').each((_,element)=>{
    const scope=$(element).closest('header,footer').length?'global':'page';
    fields.push({key:`image:${pathFor(element)}`,type:'image',value:element.name==='img'?$(element).attr('src')||'':'Inline illustration',scope,section:sectionFor($,element),node:element});
  });
  $('title,meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"],img[alt],input[placeholder],textarea[placeholder],select[aria-label]').each((_,element)=>{
    const attr=element.name==='title'?'text':element.name==='meta'?'content':element.name==='img'?'alt':$(element).attr('placeholder')!==undefined?'placeholder':'aria-label';
    const value=attr==='text'?$(element).text():$(element).attr(attr);
    if(value===undefined) return;
    fields.push({key:`attribute:${pathFor(element)}:${attr}`,type:'attribute',value,scope:$(element).closest('header,footer').length?'global':'page',section:sectionFor($,element),node:element,attr});
  });
  const sections=[];
  $('main section').each((_,element)=>sections.push({key:pathFor(element),label:$(element).find('h1,h2,h3').first().text().trim().slice(0,75)||`Section ${sections.length+1}`}));
  return {$,fields,sections};
}
export function applyContent(html,rows=[]) {
  const phone=rows.find(row=>row.key==='setting:phone')?.value;
  if(phone && /^92[0-9]{10}$/.test(phone)) html=html.replaceAll('923202953225',phone);
  const {$,fields}=inspectHtml(html);
  if(phone && /^92[0-9]{10}$/.test(phone)) $('.wa-widget').attr('data-number',phone);
  const byKey=new Map(rows.filter(row=>!row.key.startsWith('add:')).map(row=>[row.key,row]));
  for(const field of fields) {
    const row=byKey.get(field.key);
    if(!row) continue;
    if(field.type==='text') field.node.data=row.value;
    if(field.type==='attribute') {
      if(field.attr==='text') $(field.node).text(row.value);
      else $(field.node).attr(field.attr,row.value);
    }
    if(field.type==='image' && row.value) {
      if(row.value==='hide') {$(field.node).remove();continue;}
      const src=`/cms/media/${encodeURIComponent(row.value)}`;
      if(field.node.name==='img') $(field.node).attr('src',src).removeAttr('srcset');
      else $(field.node).replaceWith(`<img class="cms-replacement" src="${src}" alt="${escapeAttr($(field.node).attr('aria-label')||'Site image')}">`);
    }
  }
  const title=$('title').text();
  if(title) $('meta[property="og:title"],meta[name="twitter:title"]').attr('content',title);
  const description=$('meta[name="description"]').attr('content');
  if(description) $('meta[property="og:description"],meta[name="twitter:description"]').attr('content',description);
  const faq=[];
  $('.faqs details').each((_,element)=>{
    const name=$(element).find('summary').first().text().trim();
    const answer=$(element).find('p').first().text().trim();
    if(name&&answer) faq.push({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text:answer}});
  });
  $('script[type="application/ld+json"]').each((_,element)=>{
    try {
      const data=JSON.parse($(element).html());
      if(data['@type']==='FAQPage'&&faq.length) data.mainEntity=faq;
      if(['WebPage','AboutPage','ContactPage'].includes(data['@type'])) {data.name=title||data.name;data.description=description||data.description;}
      $(element).text(JSON.stringify(data).replaceAll('<','\\u003c'));
    } catch {}
  });
  for(const row of rows.filter(row=>row.key.startsWith('add:'))) {
    try {
      const item=JSON.parse(row.value);
      const section=sectionsByPath($).get(item.section);
      if(!section) continue;
      if(item.type==='image') $(section).append(`<figure class="cms-added"><img src="/cms/media/${encodeURIComponent(item.asset)}" alt="${escapeAttr(item.alt||'')}"></figure>`);
      else $(section).append(`<p class="cms-added">${escapeHtml(item.text||'')}</p>`);
    } catch {}
  }
  return $.html();
}
function sectionsByPath($) {const map=new Map();$('main section').each((_,el)=>map.set(pathFor(el),el));return map;}
function escapeHtml(value){return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
function escapeAttr(value){return escapeHtml(value).replaceAll('"','&quot;');}
export function newBlockKey(){return 'add:'+randomUUID();}
