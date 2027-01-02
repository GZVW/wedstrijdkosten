// Leest een lijst uit Spond (Excel of csv). Het bestand blijft op dit apparaat en wordt nergens naartoe gestuurd.
async function pakUit(buf){
  const d=new DataView(buf),dec=new TextDecoder(),uit=new Map();let e=buf.byteLength-22;
  while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw Error("geen xlsx");
  let p=d.getUint32(e+16,true);
  for(let i=d.getUint16(e+10,true);i>0;i--){
    const methode=d.getUint16(p+10,true),lang=d.getUint32(p+20,true),n=d.getUint16(p+28,true),x=d.getUint16(p+30,true),c=d.getUint16(p+32,true),kop=d.getUint32(p+42,true);
    const s=kop+30+d.getUint16(kop+26,true)+d.getUint16(kop+28,true);
    uit.set(dec.decode(new Uint8Array(buf,p+46,n)),()=>{const b=new Blob([new Uint8Array(buf,s,lang)]);return methode?new Response(b.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text():b.text()});
    p+=46+n+x+c;
  }
  return uit;
}
async function leesXlsx(buf){
  const z=await pakUit(buf),xml=async n=>new DOMParser().parseFromString(await z.get(n)(),"application/xml"),el=(x,n)=>[...x.getElementsByTagNameNS("*",n)];
  const tekst=x=>el(x,"t").filter(t=>t.parentNode.localName!=="rPh").map(t=>t.textContent).join("");
  const ss=z.has("xl/sharedStrings.xml")?el(await xml("xl/sharedStrings.xml"),"si").map(tekst):[];
  // Naam van elk blad, via de inhoudsopgave van het bestand
  const namen=new Map();
  if(z.has("xl/workbook.xml")&&z.has("xl/_rels/workbook.xml.rels")){
    const doel=new Map(el(await xml("xl/_rels/workbook.xml.rels"),"Relationship").map(r=>[r.getAttribute("Id"),r.getAttribute("Target").replace(/^\/?(xl\/)?/,"xl/")]));
    el(await xml("xl/workbook.xml"),"sheet").forEach(s=>namen.set(doel.get(s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")),s.getAttribute("name")));
  }
  const bladen=[...z.keys()].filter(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a,b)=>a.localeCompare(b,"en",{numeric:true})),uit=[];
  for(const n of bladen){
    const rijen=el(await xml(n),"row").slice(0,5000).map(r=>{const rij=[];el(r,"c").forEach((c,i)=>{
      const ref=(c.getAttribute("r")||"").match(/^[A-Z]+/),k=ref?[...ref[0]].reduce((s,l)=>s*26+l.charCodeAt(0)-64,0)-1:i,t=c.getAttribute("t"),v=el(c,"v")[0]?.textContent??"";
      if(k<300)rij[k]=(t==="s"?ss[+v]??"":t==="inlineStr"?tekst(c):t==="b"?(v==="1"?"ja":"nee"):v).trim()});
      return Array.from(rij,x=>x??"")});
    uit.push(Object.assign(rijen,{naam:namen.get(n)||""}));
  }
  return uit;
}
function leesCsv(buf){
  let t;try{t=new TextDecoder("utf-8",{fatal:true}).decode(buf)}catch(e){t=new TextDecoder("windows-1252").decode(buf)}
  t=t.replace(/^\ufeff/,"");
  const kop=t.split(/\r?\n/,1)[0],s=[";","\t",","].sort((a,b)=>kop.split(b).length-kop.split(a).length)[0],uit=[[""]];let q=false;
  for(let i=0;i<t.length;i++){
    const c=t[i],r=uit[uit.length-1];
    if(q){if(c==='"'){if(t[i+1]==='"'){r[r.length-1]+='"';i++}else q=false}else r[r.length-1]+=c}
    else if(c==='"'&&!r[r.length-1])q=true;
    else if(c===s)r.push("");
    else if(c==="\n")uit.push([""]);
    else if(c!=="\r")r[r.length-1]+=c;
  }
  return [uit.map(r=>r.map(x=>x.trim()))];
}
const KOP={vol:/^(volledige |full )?(naam|name|navn)( deelnemer| lid)?$|^(lid|leden|member|members|member name|deelnemer|deelnemers|participant|participants)$/,voor:/^(voornaam|first ?name|given name|fornavn)$/,achter:/^(achternaam|last ?name|surname|family name|etternavn)$/};
const NEE=/\b(niet|not|nee|no|absent|afwezig|afgemeld|afgewezen|geweigerd|declined|unanswered|onbeantwoord)\b/,JA=/^(ja|yes|y|x|v|1|true|waar|aanwezig|present|attending|attended|going|komt|aangemeld|geaccepteerd|bevestigd|confirmed|deelnemer)\b|^accept/;
const isJa=v=>/^[✓✔☑]/.test(v)||(!NEE.test(norm(v))&&JA.test(norm(v)));
// Zoekt een lid bij een naam: gelijk, of dezelfde woorden in een andere volgorde (Vries, Jan de)
function zoekLid(naam){
  const n=norm(naam);if(!n)return null;
  const w=n.split(" ").sort().join(" "),l=P.filter(p=>norm(p.naam)===n),m=l.length?l:P.filter(p=>norm(p.naam).split(" ").sort().join(" ")===w);
  return m.length===1?m[0]:null;
}
// Haalt uit een blad de namen en de kolommen waarin staat wie er komt
function ontleed(rijen){
  let h=-1,k={};
  for(let i=0;i<Math.min(rijen.length,20)&&h<0;i++){
    const f=r=>rijen[i].findIndex(c=>r.test(norm(c)));k={vol:f(KOP.vol),voor:f(KOP.voor),achter:f(KOP.achter)};
    if(k.vol>=0||k.voor>=0)h=i;
  }
  const naamVan=r=>{
    if(h>=0)return(k.voor>=0?[r[k.voor],k.achter>=0?r[k.achter]:""].filter(Boolean).join(" "):r[k.vol])||"";
    return r.find(c=>zoekLid(c))||r.find(c=>/^[^\d@]*\p{L}+[ ,]+[^\d@]*\p{L}+[^\d@]*$/u.test(c)&&c.length<60)||"";
  };
  const personen=[],gezien=new Set();
  rijen.slice(h+1).forEach(r=>{const naam=naamVan(r).replace(/\s+/g," ").trim(),s=norm(naam);if(s&&!/^(totaal|total|sum)$/.test(s)&&!gezien.has(s)){gezien.add(s);personen.push({naam,rij:r,lid:zoekLid(naam)})}});
  const breed=Math.max(0,...personen.map(p=>p.rij.length)),kolommen=[];
  for(let c=0;c<breed;c++){
    if([k.vol,k.voor,k.achter].includes(c)&&h>=0)continue;
    const v=personen.map(p=>p.rij[c]||"").filter(Boolean);
    if(!v.some(isJa)||new Set(v.map(norm)).size>8)continue;
    const kop=h>=0?rijen.slice(0,h+1).map(r=>r[c]).filter(Boolean).join(" "):"";
    kolommen.push({c,kop:(kop||"Kolom "+(c+1)).slice(0,70)});
  }
  return {personen,kolommen,raak:personen.filter(p=>p.lid).length};
}

let S=null;
const sluitSpond=()=>{$("spond").hidden=true;S=null;$("balk").hidden=!document.querySelector("#invoer .inv")};
const spondFout=t=>{sluitSpond();meld($("spondMsg"),t)};
$("spondKnop").onclick=()=>{$("spondMsg").textContent="";if(!keuze.w)return meld($("spondMsg"),"Voeg eerst een wedstrijd toe.");if(magWeg())$("spondBestand").click()};
$("spondBestand").onchange=async()=>{
  const f=$("spondBestand").files[0];$("spondBestand").value="";if(!f)return;
  let bladen;
  try{
    if(f.size>10e6)throw Error("te groot");
    const buf=await f.arrayBuffer();bladen=/\.csv$/i.test(f.name)?leesCsv(buf):await leesXlsx(buf);
  }catch(e){return spondFout("Dit bestand kan ik niet lezen. Gebruik de Excel-lijst (.xlsx) uit Spond.")}
  S=bladen.map(ontleed).filter(b=>b.personen.length).sort((a,b)=>b.raak-a.raak||b.personen.length-a.personen.length)[0]||null;
  if(!S)return spondFout("In dit bestand staan geen namen die ik herken.");
  // Kies vast de kolom die bij de gekozen wedstrijd hoort
  const w=W.find(x=>x.id===keuze.w),[j,m,d]=w.datum.split("-"),data=[w.datum,`${d}-${m}-${j}`,`${d}/${m}/${j}`,`${d}.${m}.${j}`,`${+d}-${+m}-${j}`];
  const past=S.kolommen.find(k=>norm(k.kop).includes(norm(w.naam)))||S.kolommen.find(k=>data.some(x=>k.kop.includes(x)));
  S.kolom=past?past.c:S.kolommen.length===1?S.kolommen[0].c:-1;
  S.personen.forEach(p=>p.keuze=p.lid?String(p.lid.id):"");
  toonSpond();
};
function toonSpond(){
  const opt=P.filter(p=>!p.verborgen);
  $("spond").hidden=false;$("balk").hidden=true; // anders valt de balk over de knoppen
  $("spond").innerHTML=`<strong>Deelnemers voor ${esc(W.find(x=>x.id===keuze.w).naam)}</strong>
    ${S.kolommen.length?`<label for="sKolom">Wie doet er mee?</label><select id="sKolom"><option value="-1">Iedereen in de lijst</option>${S.kolommen.map(k=>`<option value="${k.c}">${esc(k.kop)}</option>`).join("")}</select>`:""}
    <div id="sLijst">${S.personen.map((p,i)=>`<div class="srij" data-i="${i}"><input type="checkbox" id="s${i}"><label for="s${i}" style="margin:0;color:var(--text);font-size:1rem">${esc(p.naam)} <small></small></label>
      <select aria-label="Lid bij ${esc(p.naam)}"><option value="">Geen lid gevonden, kies zelf</option>${mag("leden")?`<option value="nieuw">Nieuw lid toevoegen: ${esc(p.naam)}</option>`:""}${(p.lid&&p.lid.verborgen?[p.lid,...opt]:opt).map(l=>`<option value="${l.id}">${esc(l.naam)}</option>`).join("")}</select></div>`).join("")}</div>
    <label for="sBedrag">Bedrag voor iedereen (mag leeg)</label><input id="sBedrag" inputmode="decimal" placeholder="0,00">
    <div class="actions"><button type="button" id="sKlaar"></button><button type="button" class="sec" id="sStop">Annuleren</button></div><div id="sMsg" role="status"></div>`;
  S.personen.forEach((p,i)=>rijVan(i).querySelector("select").value=p.keuze);
  if($("sKolom")){$("sKolom").value=S.kolom;$("sKolom").onchange=()=>{S.kolom=+$("sKolom").value;vink()}}
  vink();$("spond").scrollIntoView({behavior:"smooth",block:"start"});
}
const rijVan=i=>$("spond").querySelector(`[data-i="${i}"]`);
function vink(){S.personen.forEach((p,i)=>{const v=S.kolom<0?"":p.rij[S.kolom]||"";rijVan(i).querySelector("input").checked=S.kolom<0||isJa(v);rijVan(i).querySelector("small").textContent=v});
  // Wie meedoet bovenaan. Niet bij elk los vinkje, anders verspringt de lijst onder je vinger.
  const l=$("sLijst"),r=[...l.children];r.sort((a,b)=>a.dataset.i-b.dataset.i);r.filter(x=>x.querySelector("input").checked).concat(r.filter(x=>!x.querySelector("input").checked)).forEach(x=>l.append(x));telSpond()}
function gekozen(){return S.personen.map((p,i)=>({p,aan:rijVan(i).querySelector("input").checked,k:rijVan(i).querySelector("select").value}))}
function telSpond(){
  const g=gekozen(),a=g.filter(x=>x.aan&&x.k).length,over=g.filter(x=>x.aan&&!x.k).length;
  g.forEach((x,i)=>rijVan(i).classList.toggle("over",x.aan&&!x.k));
  $("sKlaar").textContent=`${a} ${a===1?"deelnemer":"deelnemers"} klaarzetten`;$("sKlaar").disabled=!a;
  $("sMsg").className="";$("sMsg").textContent=over?`${over} ${over===1?"naam heeft":"namen hebben"} nog geen lid en ${over===1?"wordt":"worden"} overgeslagen.`:"";
}
$("spond").onchange=e=>{if(e.target.closest(".srij"))telSpond()};
$("spond").onclick=async e=>{
  if(e.target.id==="sStop")return sluitSpond();
  if(e.target.id!=="sKlaar")return;
  const tekst=$("sBedrag").value.trim(),b=leesBedrag(tekst),wid=keuze.w;
  if(Number.isNaN(b))return meld($("sMsg"),"Dit is geen geldig bedrag. Schrijf het als 12,50.");
  const g=gekozen().filter(x=>x.aan&&x.k),nieuw=g.filter(x=>x.k==="nieuw");
  if(nieuw.length&&!confirm(`${nieuw.length} ${nieuw.length===1?"nieuw lid":"nieuwe leden"} toevoegen: ${nieuw.map(x=>x.p.naam).join(", ")}?`))return;
  if(!magWeg())return;
  e.target.disabled=true;
  const ids=new Set(g.filter(x=>x.k!=="nieuw").map(x=>+x.k));
  if(nieuw.length){
    const {data,error}=await sb.from("wk_personen").insert(nieuw.map(x=>({naam:x.p.naam}))).select("id");
    if(error){e.target.disabled=false;return meld($("sMsg"),fout(error))}
    data.forEach(x=>ids.add(x.id));
  }
  try{localStorage.setItem("wk-deel-"+wid,JSON.stringify([...ids]))}catch(e){}
  $("spond").hidden=true;S=null;wijz.clear();
  if(nieuw.length)await laadBasis();
  await laadBedragen();
  if(b!==null){ // alleen waar nog niets staat, een bestaand bedrag blijft zoals het is
    document.querySelectorAll("#invoer .inv").forEach(r=>{const id=+r.dataset.id,i=r.querySelector("[data-b]");if(ids.has(id)&&!i.value.trim()){i.value=b.toFixed(2).replace(".",",");wijz.set(id,{b:i.value,o:r.querySelector("[data-o]").value.trim()})}});
    tel();
  }
  meld($("spondMsg"),b===null?"De deelnemers staan klaar. Vul de bedragen in en klik op opslaan.":"De deelnemers en bedragen staan klaar. Controleer ze en klik op opslaan.",true);
};
