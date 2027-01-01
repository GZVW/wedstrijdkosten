// Leest de ranglijsten aller tijden die je zelf bij SwimRankings hebt gedownload.
// Alleen de tijden van gekozen leden gaan naar de database. Geboortedatums en andere personen blijven op dit apparaat.
const SR_SLAG={vs:"Vrije slag",ru:"Rugslag",ss:"Schoolslag",vl:"Vlinderslag",ws:"Wisselslag"},SR_BAAN={SCM:"25m",LCM:"50m"};
let SR=null; // naam in de lijst -> {naam,jaar,tijden}
const srDatum=v=>{ // Excel bewaart een datum als aantal dagen sinds 30 december 1899
  if(/^\d{4,6}(\.\d+)?$/.test(v))return new Date(Date.UTC(1899,11,30)+Math.floor(+v)*864e5).toISOString().slice(0,10);
  const m=/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})/.exec(v);return m?`${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`:null;
};
const srTijd=v=>{const m=/^(?:(\d{1,2}):)?(\d{1,2})\.(\d{2})$/.exec(v);return m&&+m[2]<60?`${+(m[1]||0)}:${m[2].padStart(2,"0")}.${m[3]}`:null};
const srNaam=n=>{const [a,v]=n.split(",").map(x=>x.trim());return v?`${v} ${a.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu,(x,s,l)=>s+l.toUpperCase()).replace(/\b(Van|Der|Den|De|Ter|Ten|Te|Het|'T)\b(?=\s)/g,x=>x.toLowerCase())}`:n};

function srLees(bladen,uit){
  const nodig=["COURSE","DISTANCE","STROKE","FULLNAME","BIRTHDATE","SWIMTIME","MEETDATE","MEETCITY","MEETNAME"];let raak=0;
  for(const rijen of bladen){
    const h=rijen.findIndex(r=>r.includes("FULLNAME")&&r.includes("SWIMTIME"));if(h<0)continue;
    // Alleen gewone afstanden. "Lap" zijn tussentijden, "4 x" zijn estafettes en "Top Results" staat dubbel.
    const b=/^(\d+)m (vs|ru|ss|vl|ws)$/.exec(rijen.naam);if(!b)continue;
    const k=Object.fromEntries(nodig.map(n=>[n,rijen[h].indexOf(n)]));if(nodig.some(n=>k[n]<0))continue;
    for(const r of rijen.slice(h+1)){
      const w=n=>r[k[n]]||"",naam=w("FULLNAME"),tijd=srTijd(w("SWIMTIME")),datum=srDatum(w("MEETDATE")),baan=SR_BAAN[w("COURSE")];
      if(!naam||!tijd||!datum||!baan||w("DISTANCE")!==b[1]||w("STROKE")!==b[2])continue;
      const jaar=(srDatum(w("BIRTHDATE"))||"").slice(0,4),s=naam+"|"+w("BIRTHDATE");
      if(!uit.has(s))uit.set(s,{naam:srNaam(naam),jaar,tijden:new Map()});
      const t={baan,slag:SR_SLAG[b[2]],afstand:+b[1],tijd,datum,plaats:[w("MEETNAME"),w("MEETCITY")].filter(Boolean).join(", ").slice(0,80)};
      uit.get(s).tijden.set([t.baan,t.slag,t.afstand,t.tijd,t.datum].join("|"),t);raak++;
    }
  }
  return raak;
}
$("srKnop").onclick=()=>$("srBestand").click();
$("srBestand").onchange=async()=>{
  const l=[...$("srBestand").files],msg=$("srMsg"),uit=new Map(),fouten=[];$("srBestand").value="";if(!l.length)return;
  msg.className="";msg.textContent="Bezig met lezen...";$("srUit").innerHTML="";SR=null;
  for(const f of l){try{if(f.size>20e6||!srLees(await leesXlsx(await f.arrayBuffer()),uit))throw 0}catch(e){fouten.push(f.name)}}
  if(!uit.size)return meld(msg,"Hierin staan geen tijden die ik herken. Kies de Excel-lijst van de club, met SwimRankings op Nederlands.");
  msg.textContent="";if(fouten.length)meld(msg,`Niet gelezen: ${fouten.join(", ")}. De andere lijsten wel.`);
  SR=uit;srToon();
};
function srToon(){
  const wie=[...SR.entries()].sort((a,b)=>a[1].naam.localeCompare(b[1].naam,"nl")),sleutel=n=>norm(n).split(" ").sort().join(" ");
  const leden=P.filter(p=>!p.verborgen),zoek=p=>{const r=wie.filter(([,x])=>sleutel(x.naam)===sleutel(p.naam));return r.length===1?r[0][0]:""};
  const rij=leden.map(p=>({p,s:zoek(p)})).sort((a,b)=>!a.s-!b.s||a.p.naam.localeCompare(b.p.naam,"nl"));
  // Wie nog geen lid is, met de laatst verbeterde tijd bovenaan
  const al=new Set(P.map(p=>sleutel(p.naam))),laatst=x=>[...x.tijden.values()].reduce((m,t)=>t.datum>m?t.datum:m,"");
  const nieuw=wie.map(([s,x])=>({s,x,d:laatst(x)})).filter(({x})=>!al.has(sleutel(x.naam))).sort((a,b)=>b.d.localeCompare(a.d)),jaar=new Date().getFullYear()-2;
  $("srUit").innerHTML=(nieuw.length?`<h3>Nog geen lid (${nieuw.length})</h3><p class="who" style="margin:0">Vink aan wie je als lid wilt toevoegen. Wie het laatst een tijd verbeterde, staat bovenaan.</p>
    <div class="snel"><button type="button" class="sec" data-snel="${jaar}">Kies sinds ${jaar}</button><button type="button" class="sec" data-snel="0">Kies iedereen</button><button type="button" class="sec" data-snel="9999">Kies niemand</button></div>
    <input type="search" id="srZoek" placeholder="Zoek een naam..." aria-label="Zoek een naam">
    <div id="srNieuw">${nieuw.map(({s,x,d},i)=>`<div class="srij" data-n="${esc(s)}" data-d="${d}"><input type="checkbox" id="sn${i}"><label for="sn${i}">${esc(x.naam)}<small>${x.jaar?x.jaar+", ":""}${x.tijden.size} ${x.tijden.size===1?"tijd":"tijden"}, laatste ${datumNL(d)}</small></label></div>`).join("")}</div>`:"")
    +(rij.length?`<h3>Al lid (${rij.length})</h3>`:"")+`<div id="srLijst">${rij.map(({p})=>`<div class="srij" data-p="${p.id}"><input type="checkbox" id="sr${p.id}"><label for="sr${p.id}">${esc(p.naam)}<small></small></label>
    <select aria-label="Zwemmer in SwimRankings bij ${esc(p.naam)}"><option value="">Niet gevonden, kies zelf of sla over</option>${wie.map(([s,x])=>`<option value="${esc(s)}">${esc(x.naam)}${x.jaar?" ("+x.jaar+")":""}</option>`).join("")}</select></div>`).join("")}</div>
    <div class="actions"><button type="button" id="srKlaar"></button><button type="button" class="sec" id="srStop">Annuleren</button></div>`;
  rij.forEach(({p,s})=>{const r=srRij(p.id);r.querySelector("select").value=s;r.querySelector("input").checked=!!s});
  srTel();
}
const srNieuw=()=>[...$("srUit").querySelectorAll("#srNieuw input:checked")].map(i=>SR.get(i.closest(".srij").dataset.n));
const srRij=id=>$("srUit").querySelector(`[data-p="${id}"]`);
function srKeuze(){return [...$("srUit").querySelectorAll("#srLijst .srij")].map(r=>({r,id:+r.dataset.p,aan:r.querySelector("input").checked,x:SR.get(r.querySelector("select").value)}))}
function srTel(){
  const k=srKeuze(),a=k.filter(x=>x.aan&&x.x),nw=srNieuw(),n=a.reduce((s,x)=>s+x.x.tijden.size,0)+nw.reduce((s,x)=>s+x.tijden.size,0),w=a.length+nw.length;
  k.forEach(({r,x})=>{r.querySelector("small").textContent=x?`${x.tijden.size} ${x.tijden.size===1?"tijd":"tijden"}`:"Geen tijden gekozen";r.querySelector("input").disabled=!x});
  $("srKlaar").textContent=`${n} ${n===1?"tijd":"tijden"} van ${w} ${w===1?"zwemmer":"zwemmers"} inlezen`;$("srKlaar").disabled=!n;
}
$("srUit").oninput=e=>{if(e.target.id!=="srZoek")return;const q=norm(e.target.value);$("srUit").querySelectorAll("#srNieuw .srij").forEach(r=>r.style.display=norm(SR.get(r.dataset.n).naam).includes(q)?"":"none")};
$("srUit").onchange=e=>{const r=e.target.closest(".srij");if(!r||!SR)return;if(e.target.tagName==="SELECT")r.querySelector("input").checked=!!e.target.value;srTel()};
$("srUit").onclick=async e=>{
  const msg=$("srMsg");
  if(e.target.id==="srStop"){SR=null;$("srUit").innerHTML="";msg.textContent="";return}
  if(e.target.dataset.snel!==undefined){$("srUit").querySelectorAll("#srNieuw .srij").forEach(r=>r.querySelector("input").checked=r.dataset.d.slice(0,4)>=e.target.dataset.snel);return srTel()}
  if(e.target.id!=="srKlaar")return;
  const nw=srNieuw(),k=srKeuze().filter(x=>x.aan&&x.x),twee=k.find((x,i)=>k.findIndex(y=>y.x===x.x)!==i);
  if(twee)return meld(msg,`${twee.x.naam} is bij twee leden gekozen. Kies per zwemmer één lid.`);
  const ook=k.find(x=>nw.includes(x.x));
  if(ook)return meld(msg,`${ook.x.naam} is al aan een lid gekoppeld. Haal het vinkje weg bij "Nog geen lid".`);
  if(nw.length&&!confirm(`${nw.length} ${nw.length===1?"nieuw lid":"nieuwe leden"} toevoegen, met hun tijden? Kies alleen wie nu bij de club zwemt.`))return;
  e.target.disabled=true;msg.textContent="";
  // Eerst controleren of de query is uitgevoerd, zodat er geen leden zonder tijden ontstaan
  const proef=await sb.rpc("hm_import_tijden",{p_data:[]});
  if(proef.error){e.target.disabled=false;return meld(msg,proef.error.code==="PGRST202"?"Voer eerst swimrankings.sql uit in Supabase.":fout(proef.error))}
  if(nw.length){
    const {data,error}=await sb.from("wk_personen").insert(nw.map(x=>({naam:x.naam}))).select("id,naam");
    if(error){e.target.disabled=false;return meld(msg,fout(error))}
    nw.forEach(x=>{const i=data.findIndex(d=>d.naam===x.naam);k.push({id:data.splice(i,1)[0].id,x})});
  }
  const rijen=k.flatMap(x=>[...x.x.tijden.values()].map(t=>({persoon_id:x.id,...t})));
  let n=0;
  for(let i=0;i<rijen.length;i+=1000){
    const {data,error}=await sb.rpc("hm_import_tijden",{p_data:rijen.slice(i,i+1000)});
    if(error){SR=null;$("srUit").innerHTML="";await laadBasis();return meld(msg,`Het inlezen is halverwege gestopt (${nw.length} leden en ${n} tijden toegevoegd). Kies de lijsten opnieuw, dan gaat hij verder. `+fout(error))}
    n+=data;
  }
  SR=null;$("srUit").innerHTML="";if(nw.length)await laadBasis();
  const al=rijen.length-n;
  meld(msg,`${n} ${n===1?"tijd":"tijden"} toegevoegd bij ${k.length} ${k.length===1?"lid":"leden"}${nw.length?`, waarvan ${nw.length} nieuw`:""}.`+(al?` ${al} stonden er al.`:""),true);
};
