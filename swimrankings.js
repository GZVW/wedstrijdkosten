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
  if(!rij.length)return meld($("srMsg"),"Voeg eerst leden toe. De tijden worden aan hun naam gekoppeld.");
  $("srUit").innerHTML=`<div id="srLijst">${rij.map(({p})=>`<div class="srij" data-p="${p.id}"><input type="checkbox" id="sr${p.id}"><label for="sr${p.id}">${esc(p.naam)}<small></small></label>
    <select aria-label="Zwemmer in SwimRankings bij ${esc(p.naam)}"><option value="">Niet gevonden, kies zelf of sla over</option>${wie.map(([s,x])=>`<option value="${esc(s)}">${esc(x.naam)}${x.jaar?" ("+x.jaar+")":""}</option>`).join("")}</select></div>`).join("")}</div>
    <div class="actions"><button type="button" id="srKlaar"></button><button type="button" class="sec" id="srStop">Annuleren</button></div>`;
  rij.forEach(({p,s})=>{const r=srRij(p.id);r.querySelector("select").value=s;r.querySelector("input").checked=!!s});
  srTel();
}
const srRij=id=>$("srUit").querySelector(`[data-p="${id}"]`);
function srKeuze(){return [...$("srUit").querySelectorAll(".srij")].map(r=>({r,id:+r.dataset.p,aan:r.querySelector("input").checked,x:SR.get(r.querySelector("select").value)}))}
function srTel(){
  const k=srKeuze(),a=k.filter(x=>x.aan&&x.x),n=a.reduce((s,x)=>s+x.x.tijden.size,0);
  k.forEach(({r,x})=>{r.querySelector("small").textContent=x?`${x.tijden.size} ${x.tijden.size===1?"tijd":"tijden"}`:"Geen tijden gekozen";r.querySelector("input").disabled=!x});
  $("srKlaar").textContent=`${n} ${n===1?"tijd":"tijden"} van ${a.length} ${a.length===1?"lid":"leden"} inlezen`;$("srKlaar").disabled=!n;
}
$("srUit").onchange=e=>{const r=e.target.closest(".srij");if(!r||!SR)return;if(e.target.tagName==="SELECT")r.querySelector("input").checked=!!e.target.value;srTel()};
$("srUit").onclick=async e=>{
  const msg=$("srMsg");
  if(e.target.id==="srStop"){SR=null;$("srUit").innerHTML="";msg.textContent="";return}
  if(e.target.id!=="srKlaar")return;
  const k=srKeuze().filter(x=>x.aan&&x.x),twee=k.find((x,i)=>k.findIndex(y=>y.x===x.x)!==i);
  if(twee)return meld(msg,`${twee.x.naam} is bij twee leden gekozen. Kies per zwemmer één lid.`);
  const rijen=k.flatMap(x=>[...x.x.tijden.values()].map(t=>({persoon_id:x.id,...t})));
  e.target.disabled=true;msg.textContent="";let n=0;
  for(let i=0;i<rijen.length;i+=1000){
    const {data,error}=await sb.rpc("hm_import_tijden",{p_data:rijen.slice(i,i+1000)});
    if(error){e.target.disabled=false;return meld(msg,error.code==="PGRST202"?"Voer eerst swimrankings.sql uit in Supabase.":(n?`Er zijn ${n} tijden toegevoegd, daarna ging het mis. Je kunt het veilig opnieuw proberen. `:"")+fout(error))}
    n+=data;
  }
  SR=null;$("srUit").innerHTML="";
  const al=rijen.length-n;
  meld(msg,`${n} ${n===1?"tijd":"tijden"} toegevoegd bij ${k.length} ${k.length===1?"lid":"leden"}.`+(al?` ${al} stonden er al.`:""),true);
};
