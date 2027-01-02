let R={hoofd:false,rechten:[]},F=[],ikMail="",hoofdMails=new Set(),A=[],B=null,W=[],P=[],actief=new Set(),hoe="w",keuze={w:null,p:null},stand=new Map(),wijz=new Map(),wId=null,pId=null,vraag=0;
// Losse vensters: admin.html?v=personen, ?v=wedstrijden, ?v=bedragen en ?v=functies
const VENSTERS={personen:"Leden",wedstrijden:"Wedstrijden",bedragen:"Bedragen",functies:"Rollen en machtigingen"};
// Welke rechten heeft dit account? Zolang functies.sql niet is uitgevoerd, mag een beheerder alles behalve functies aanpassen.
async function haalRechten(){
  const {data,error}=await sb.rpc("hm_mijn_rechten");
  if(!error)return data;
  return {hoofd:false,eigenaar:false,functie:null,rechten:await isAdmin()?["leden","leden_mail","leden_weg","tijden","aanvragen","wedstrijden","bedragen","records","backup"]:[]};
}
// Uitleg uit de database zelf (P0001) is al duidelijk genoeg
const foutOud=fout;fout=e=>e.code==="P0001"?e.message:e.code==="42501"?"Je rol heeft hier geen recht voor.":foutOud(e);
// Zolang rollen.sql niet is uitgevoerd: de oude lijst
async function haalHoofden(){const r=await sb.rpc("hm_hoofdlijst");return r.error?.code==="PGRST202"?sb.rpc("hm_hoofden_lijst"):r}
const mag=r=>R.hoofd||R.rechten.includes(r)||(r==="bedragen_zien"&&R.rechten.includes("bedragen"));
const magVenster=()=>venster==="functies"?mag("rollen"):venster==="personen"?mag("leden")||mag("aanvragen")||mag("toekennen"):mag(venster==="bedragen"?"bedragen_zien":venster);
// Zonder hoofdbeheerder te zijn kun je alleen uitdelen wat je zelf mag. De database controleert dit ook.
const alleenHoofd=r=>r==="rollen"||r==="toekennen";
const magUitdelen=f=>R.hoofd||f.rechten.every(r=>r==="gewoon"||(!alleenHoofd(r)&&mag(r)));
const mijnRol=id=>P.some(p=>p.email===ikMail&&B?.get(p.id)===id);
const gevraagd=new URLSearchParams(location.search).get("v")||location.hash.slice(1),venster=VENSTERS[gevraagd]?gevraagd:"bedragen";
$("titel").textContent=VENSTERS[venster];document.title=VENSTERS[venster]+" GZVW";$("t-"+venster).hidden=false;
addEventListener("hashchange",()=>location.reload());
// Onthoudt de gekozen wedstrijd, zodat een nieuwe wedstrijd klaarstaat bij Bedragen
const onthoud=id=>{try{sessionStorage.setItem("wk-wedstrijd",id)}catch(e){}};
try{keuze.w=+sessionStorage.getItem("wk-wedstrijd")||null}catch(e){}

async function start(){
  const {data:{session}}=await sb.auth.getSession();
  let ok=false;
  if(session){ikMail=session.user.email.toLowerCase();R=await haalRechten();ok=magVenster();if(!ok)$("loginMsg").textContent="Dit account heeft geen toegang tot dit scherm."}
  $("loginBox").hidden=ok;$("beheer").hidden=!ok;
  if(ok&&venster==="functies")return laadFuncties();
  if(ok){if(R.hoofd||mag("leden"))controleer();await laadBasis();if(venster==="bedragen")await laadBedragen()}
}
$("loginBox").onsubmit=async e=>{
  e.preventDefault();$("loginMsg").textContent="";
  const {error}=await sb.auth.signInWithPassword({email:$("email").value.trim(),password:$("ww").value});
  if(error)return meld($("loginMsg"),fout(error));
  $("ww").value="";start();
};
addEventListener("hm-uitloggen",e=>{if(magWeg())wijz.clear();else e.preventDefault()});

// Waarschuwt als de Supabase-instellingen niet veilig of niet compleet zijn
async function controleer(){
  try{
    const s=await (await fetch(CONFIG.SUPABASE_URL+"/auth/v1/settings",{headers:{apikey:CONFIG.SUPABASE_ANON_KEY}})).json();
    const t=[];
    if(s.mailer_autoconfirm===true)t.push("Zet in Supabase ‘Confirm email’ aan. Nu kan iemand een account maken met het mailadres van een ander en diens kosten zien.");
    if(s.disable_signup===true)t.push("Zet in Supabase ‘Allow new users to sign up’ aan. Nu kunnen leden nog geen account aanmaken.");
    $("waarschuwing").hidden=!t.length;$("waarschuwing").textContent=t.join(" ");
  }catch(e){}
}
// Haalt alles op, ook boven de 1000 regels per keer
async function alles(tabel,kolommen,filter=q=>q){
  const uit=[];
  for(let i=0;;i+=1000){
    const {data,error}=await filter(sb.from(tabel).select(kolommen)).order("id").range(i,i+999);
    if(error)throw error;
    uit.push(...data);if(data.length<1000)return uit;
  }
}
// Pas beschikbaar als verbergen.sql is uitgevoerd
const kanVerbergen=()=>P.some(p=>"verborgen" in p);
// Alleen namen, zonder mailadressen: meer is voor wedstrijden en bedragen niet nodig
async function namen(){
  const {data,error}=await sb.rpc("hm_ledenlijst");
  if(!error)return data;
  if(error.code==="PGRST202")return alles("wk_personen","*");
  throw error;
}
async function laadBasis(){
  try{
    const [w,p,a]=await Promise.all([alles("wk_wedstrijden","*"),venster==="personen"?alles("wk_personen","*"):namen(),venster==="personen"?sb.rpc("wk_accounts"):{data:[]}]);
    if(a.error)throw a.error;
    W=w.sort((a,b)=>b.datum.localeCompare(a.datum)||b.id-a.id);
    P=p.sort((a,b)=>a.naam.localeCompare(b.naam,"nl"));
    actief=new Set(a.data);
  }catch(e){$("invoer").innerHTML=`<div class="msg">${esc(fout(e))}</div>`;return}
  if(venster==="personen"){ // B blijft null zolang functies.sql niet is uitgevoerd
    const [b,f,h]=await Promise.all([sb.from("hm_beheerders").select("persoon_id,functie_id"),sb.from("hm_functies").select("*").order("id"),R.hoofd?haalHoofden():{data:[]}]);
    B=b.error||f.error?null:new Map(b.data.map(x=>[x.persoon_id,x.functie_id]));F=f.data||[];
    H=h.data||[];hoofdMails=new Set(H.map(x=>x.email));if(R.hoofd)hoofdMails.add(ikMail);
    $("pRol").innerHTML=`<option value="">${esc(lidNaam())}</option>`+rollen().filter(magUitdelen).map(x=>`<option value="${x.id}">${esc(x.naam)}</option>`).join("");
    $("pBeheerVeld").hidden=!B||!mag("toekennen")||!!pId;
    $("pVerbergVeld").hidden=!kanVerbergen();
    $("pForm").hidden=!mag("leden");$("srVak").hidden=!(mag("leden")&&mag("tijden"));
    $("pEmail").disabled=!mag("leden_mail");$("pEmail").placeholder=mag("leden_mail")?"mag je later invullen":"Je rol mag dit niet invullen";
    if(mag("aanvragen")){const a=await sb.rpc("hm_aanvragen_lijst");A=a.error?[]:a.data;toonA()}
  }
  if(venster==="wedstrijden"){const {error}=await sb.from("wk_wedstrijden").select("spond_link").limit(1);$("wSpondVeld").hidden=!!error} // pas na tijden-en-spond.sql
  if(!W.some(x=>x.id===keuze.w))keuze.w=W[0]?.id??null;
  const zichtbaar=P.filter(p=>!p.verborgen);
  if(!zichtbaar.some(x=>x.id===keuze.p))keuze.p=zichtbaar[0]?.id??null;
  toonKeuze();toonW();toonP();
}

/* ---- Bedragen ---- */
// Deelnemers uit Spond bij de gekozen wedstrijd; blijft op dit toestel bewaard (alleen nummers, geen namen)
let deel=new Set(),alleenDeel=false;
function leesDeel(){
  deel=new Set();if(hoe==="w")try{deel=new Set(JSON.parse(localStorage.getItem("wk-deel-"+keuze.w)||"[]"))}catch(e){}
  alleenDeel=deel.size>0;$("spondVak").hidden=hoe!=="w"||!mag("bedragen");if(hoe!=="w")$("spond").hidden=true;$("deelBalk").hidden=true;
}
function toonDeel(){
  $("deelBalk").hidden=!deel.size;
  $("deelBalk").innerHTML=`${deel.size} ${deel.size===1?"deelnemer":"deelnemers"} uit Spond klaargezet.<br><button type="button" class="sec">${alleenDeel?"Toon alle leden":"Toon alleen de deelnemers"}</button>`;
}
$("deelBalk").onclick=e=>{if(e.target.tagName==="BUTTON"){alleenDeel=!alleenDeel;toonDeel();filter()}};
const magWeg=()=>!wijz.size||confirm("Je hebt bedragen die nog niet zijn opgeslagen. Toch doorgaan?");
addEventListener("beforeunload",e=>{if(wijz.size)e.preventDefault()});
$("hoe").onclick=e=>{
  const b=e.target.closest("button");if(!b||b.dataset.h===hoe||!magWeg())return;
  hoe=b.dataset.h;document.querySelectorAll("#hoe button").forEach(x=>x.classList.toggle("on",x===b));
  $("zoek").value="";toonKeuze();laadBedragen();
};
$("keuze").onchange=()=>{
  if(!magWeg()){$("keuze").value=keuze[hoe];return}
  keuze[hoe]=+$("keuze").value;if(hoe==="w")onthoud(keuze.w);laadBedragen();
};
function toonKeuze(){
  $("keuzeLbl").textContent=hoe==="w"?"Wedstrijd":"Persoon";
  $("keuze").innerHTML=(hoe==="w"?W.map(w=>[w.id,`${datumNL(w.datum)}: ${w.naam}`]):P.filter(p=>!p.verborgen).map(p=>[p.id,p.naam])).map(([i,t])=>`<option value="${i}">${esc(t)}</option>`).join("");
  $("keuze").value=keuze[hoe]??"";
}
async function laadBedragen(){
  wijz.clear();stand.clear();$("bedragMsg").textContent="";
  const v=++vraag,k=keuze[hoe],kolom=hoe==="w"?"wedstrijd_id":"persoon_id",ander=hoe==="w"?"persoon_id":"wedstrijd_id";
  $("balk").hidden=true;leesDeel();
  if(!W.length||!P.some(p=>!p.verborgen)){$("invoer").innerHTML=`<div class="msg">Voeg eerst ${[W.length?"":'<a href="?v=wedstrijden">een wedstrijd</a>',P.some(p=>!p.verborgen)?"":'<a href="?v=personen">een lid</a>'].filter(Boolean).join(" en ")} toe.</div>`;return}
  $("invoer").innerHTML='<div class="msg">Laden...</div>';
  try{
    const r=await alles("wk_kosten","*",q=>q.eq(kolom,k));
    if(v!==vraag)return;
    r.forEach(x=>stand.set(x[ander],{b:Number(x.bedrag).toFixed(2).replace(".",","),o:x.opmerking||""}));
  }catch(e){if(v===vraag)$("invoer").innerHTML=`<div class="msg">${esc(fout(e))}</div>`;return}
  const rijen=(hoe==="w"?P.filter(p=>!p.verborgen||stand.has(p.id)).map(p=>[p.id,p.naam,""]):W.map(w=>[w.id,w.naam,datumNL(w.datum)+(w.plaats?", "+w.plaats:"")]));
  // Per wedstrijd: wie meedoet of al een bedrag heeft bovenaan, de andere leden eronder
  const boven=r=>hoe==="w"&&(deel.has(r[0])||stand.has(r[0])),top=rijen.filter(boven),rest=rijen.filter(r=>!boven(r));
  const blok=(l,kop)=>!l.length?"":`<section class="groepje">${kop?`<h3>${kop}</h3>`:""}<div class="list">${l.map(rijHtml).join("")}</div></section>`;
  $("invoer").innerHTML=blok(top,`Deelnemers (${top.length})`)+blok(rest,top.length?"Andere leden":"");
  function rijHtml([id,n,s]){
    const x=stand.get(id)||{b:"",o:""};
    return `<div class="inv" data-id="${id}" data-z="${esc((n+" "+s).toLowerCase())}"><div class="naam"><div class="slag">${esc(n)}</div>${s?`<div class="wie">${esc(s)}</div>`:""}
      <button type="button" class="link" data-op ${x.o?"hidden":""}>+ opmerking</button></div>
      <div class="eur"><span>€</span><input data-b inputmode="decimal" enterkeyhint="next" placeholder="0,00" value="${esc(x.b)}" aria-label="Bedrag ${esc(n)}"></div>
      <input data-o class="opm" placeholder="bijv. startgeld en vervoer" value="${esc(x.o)}" aria-label="Opmerking ${esc(n)}" ${x.o?"":"hidden"}></div>`}
  if(!mag("bedragen")){ // alleen bekijken
    $("invoer").querySelectorAll("input").forEach(x=>x.disabled=true);$("invoer").querySelectorAll("[data-op]").forEach(x=>x.hidden=true);$("bewaar").hidden=true;
  }
  $("balk").hidden=false;toonDeel();filter();tel();
}
const leesBedrag=t=>{t=t.replace(/[€\s]/g,"");if(!t)return null;return /^\d{1,5}([.,]\d{1,2})?$/.test(t)?Number(t.replace(",",".")):NaN};
function tel(){
  let s=0;document.querySelectorAll("#invoer [data-b]").forEach(i=>{const b=leesBedrag(i.value);i.classList.toggle("mis",Number.isNaN(b));if(b)s+=centen(b)});
  $("balkTot").textContent=euro(s);
  $("bewaar").disabled=!wijz.size;$("bewaar").textContent=wijz.size?`${wijz.size} ${wijz.size===1?"wijziging":"wijzigingen"} opslaan`:"Alles opgeslagen";
}
function filter(){
  const q=$("zoek").value.toLowerCase().trim();document.querySelectorAll("#invoer .inv").forEach(r=>r.hidden=(!!q&&!r.dataset.z.includes(q))||(!q&&alleenDeel&&!deel.has(+r.dataset.id)&&!r.querySelector("[data-b]").value.trim()));
  document.querySelectorAll("#invoer .groepje").forEach(g=>g.hidden=!g.querySelector(".inv:not([hidden])"));
}
$("zoek").oninput=filter;
$("invoer").oninput=e=>{
  const r=e.target.closest(".inv"),id=+r.dataset.id,b=r.querySelector("[data-b]").value.trim(),o=r.querySelector("[data-o]").value.trim(),x=stand.get(id)||{b:"",o:""};
  b===x.b&&o===x.o?wijz.delete(id):wijz.set(id,{b,o});
  $("bedragMsg").textContent="";tel();
};
$("invoer").onclick=e=>{if(e.target.dataset.op===undefined)return;const o=e.target.closest(".inv").querySelector("[data-o]");e.target.hidden=true;o.hidden=false;o.focus()};
$("invoer").onkeydown=e=>{ // Enter springt naar het volgende bedrag
  if(e.key!=="Enter"||e.target.dataset.b===undefined)return;
  const l=[...document.querySelectorAll("#invoer .inv:not([hidden]) [data-b]")],n=l[l.indexOf(e.target)+1];e.preventDefault();n?(n.focus(),n.select()):e.target.blur();
};
$("bewaar").onclick=async()=>{
  const erin=[],eruit=[],msg=$("bedragMsg"),k=keuze[hoe],kolom=hoe==="w"?"wedstrijd_id":"persoon_id",ander=hoe==="w"?"persoon_id":"wedstrijd_id";
  for(const [id,{b,o}] of wijz){
    const n=leesBedrag(b);
    if(Number.isNaN(n))return meld(msg,`"${b}" is geen geldig bedrag. Schrijf het als 12,50.`);
    if(n===null&&o)return meld(msg,"Er staat een opmerking zonder bedrag. Vul ook een bedrag in, of maak de opmerking leeg.");
    n===null?eruit.push(id):erin.push({[kolom]:k,[ander]:id,bedrag:n,opmerking:o||null});
  }
  $("bewaar").disabled=true;$("invoer").inert=true;
  try{
    if(erin.length){const {error}=await sb.from("wk_kosten").upsert(erin,{onConflict:"persoon_id,wedstrijd_id"});if(error)throw error}
    if(eruit.length){const {error}=await sb.from("wk_kosten").delete().eq(kolom,k).in(ander,eruit);if(error)throw error}
    await laadBedragen();meld(msg,"Opgeslagen. De bedragen staan nu in het overzicht.",true);
  }catch(e){meld(msg,"Opslaan mislukt. "+fout(e));tel()}
  finally{$("invoer").inert=false}
};

/* ---- Wedstrijden en personen ---- */
const knoppen=(id,extra="",weg=true)=>`<div class="small">${extra}<button class="sec" data-edit="${id}">Bewerken</button>${weg?`<button class="del" data-del="${id}">Verwijderen</button>`:""}</div>`;
function toonW(){$("wLijst").innerHTML=W.map(w=>`<div class="rec"><div><div class="what">${esc(w.naam)}</div><div class="who">${datumNL(w.datum)}${w.plaats?", "+esc(w.plaats):""}</div>${w.spond_link?'<span class="status aan">Spond-link</span>':""}${knoppen(w.id)}</div></div>`).join("")||'<div class="msg">Nog geen wedstrijden.</div>'}
const naamF=id=>F.find(f=>f.id===id)?.naam||"Rol";
// De rol Leden is voor iedereen zonder andere rol en wordt niet per persoon bewaard
const lidNaam=()=>F.find(f=>f.standaard==="lid")?.naam||"Lid",rollen=()=>F.filter(f=>f.standaard!=="lid");
function magRolVan(p){const f=F.find(x=>x.id===B.get(p.id));return R.hoofd||(mag("toekennen")&&p.email!==ikMail&&(!f||magUitdelen(f)))}
function rol(p){
  const k=mag("leden")?knoppen(p.id,"",mag("leden_weg")):"";
  if(!B)return k;
  const hoofd=!!p.email&&hoofdMails.has(p.email);
  if(hoofd&&!(R.hoofd&&H.some(h=>h.email===p.email)))return ` <span class="status bh">Hoofdbeheerder</span>${k}`;
  const r=B.get(p.id);
  const enige=hoofd&&H.length<2;
  return (hoofd?' <span class="status bh">Hoofdbeheerder</span>':r?` <span class="status bh">${esc(naamF(r))}</span>`:"")
    +(p.email&&magRolVan(p)?`<label class="rolkeuze">Rol <select data-rol="${p.id}" ${enige?"disabled":""}><option value="">${esc(lidNaam())}</option>${rollen().filter(magUitdelen).map(f=>`<option value="${f.id}" ${f.id===r&&!hoofd?"selected":""}>${esc(f.naam)}</option>`).join("")}${R.hoofd&&(hoofd||actief.has(p.email))?`<option value="hoofd" ${hoofd?"selected":""}>Hoofdbeheerder</option>`:""}</select></label>${enige?'<small class="enige">Enige hoofdbeheerder. Maak eerst een ander lid hoofdbeheerder, dan kun je dit wijzigen.</small>':""}`:"")+k;
}
const RNAAM={leden:"leden toevoegen en wijzigen",leden_mail:"mailadressen koppelen",leden_weg:"leden verwijderen",tijden:"tijden uit SwimRankings inlezen",bedragen_zien:"alle bedragen bekijken",aanvragen:"aanvragen goedkeuren",wedstrijden:"wedstrijden beheren",bedragen:"alle bedragen zien en wijzigen",records:"clubrecords beheren",backup:"een back-up met alle gegevens downloaden",rollen:"rollen en machtigingen aanpassen",toekennen:"leden een rol geven"};
const magBeheer=(naam,email,id,f)=>{
  const samen=P.filter(x=>x.email===email&&x.id!==id).map(x=>x.naam),kan=F.find(x=>x.id===f).rechten.map(x=>RNAAM[x]).filter(Boolean);
  return confirm(`${naam} de rol ${naamF(f)} geven? `+(kan.length?`${naam} kan dan: ${kan.join(", ")}.`:"Deze rol heeft nog geen rechten. Die zet je aan bij Rollen en machtigingen.")
    +(samen.length?` Dit geldt voor iedereen die inlogt met ${email}, dus ook ${samen.join(" en ")}.`:""));
};
async function zetBeheer(id,f){
  const t=sb.from("hm_beheerders"),{error}=await (f?t.upsert({persoon_id:id,functie_id:f}):t.delete().eq("persoon_id",id));
  return error;
}
const hoofdVraag=p=>{
  const samen=P.filter(x=>x.email===p.email&&x.id!==p.id).map(x=>x.naam);
  return confirm(`${p.naam} hoofdbeheerder maken? ${p.naam} kan dan alles wat jij kunt: alle gegevens wijzigen, rollen geven en intrekken, back-ups terugzetten, en ook jou als hoofdbeheerder weghalen.`+(samen.length?` Dit geldt voor iedereen die inlogt met ${p.email}, dus ook ${samen.join(" en ")}.`:""));
};
async function wisselHoofd(p,h,keuze){
  const oud=h?"hoofd":B.get(p.id)||"",ik=p.email===ikMail,f=+keuze.value||null;
  const ok=!h?hoofdVraag(p):confirm(`${ik?"Je bent":p.naam+" is"} dan geen hoofdbeheerder meer en krijgt de rol ${f?naamF(f):lidNaam()}.`+(ik?" Je kunt dit niet zelf terugdraaien.":"")+" Doorgaan?");
  if(!ok){keuze.value=oud;return}
  keuze.disabled=true;
  // Eerst de nieuwe rol, want daarna kan iemand die zichzelf weghaalt dit niet meer
  let fo=h?await zetBeheer(p.id,f):null;
  if(!fo)fo=(await sb.rpc(h?"hm_wis_hoofd":"hm_maak_hoofd",h?{p_user:h.user_id}:{p_persoon:p.id})).error;
  if(fo){keuze.disabled=false;keuze.value=oud;return alert(fout(fo))}
  if(h&&ik)return location.replace("/");
  await laadBasis();
}
$("pLijst").onchange=async e=>{
  const p=P.find(x=>x.id===+e.target.dataset.rol);if(!p)return;
  const h=H.find(x=>x.email===p.email&&hoofdMails.has(x.email));
  if(h||e.target.value==="hoofd")return wisselHoofd(p,h,e.target);
  const f=+e.target.value||null,oud=B.get(p.id)||"";
  const ok=f?magBeheer(p.naam,p.email,p.id,f):confirm(`${p.naam} de rol ${lidNaam()} geven? Alle beheerrechten vervallen. Het lid zelf en de ingevoerde bedragen blijven staan.`);
  if(!ok){e.target.value=oud;return}
  e.target.disabled=true;
  const fo=await zetBeheer(p.id,f);
  if(fo){e.target.disabled=false;e.target.value=oud;return alert(fout(fo))}
  await laadBasis();
};
// Aanvragen: iemand maakte zelf een account en wacht op goedkeuring
const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
function toonA(){
  const wacht=A.filter(a=>!a.afgewezen),af=A.filter(a=>a.afgewezen),vrij=P.filter(p=>!p.email);
  const kaart=a=>{
    const zelfde=vrij.find(p=>norm(p.naam)===norm(a.naam)),bezet=!zelfde&&P.find(p=>p.email&&norm(p.naam)===norm(a.naam));
    return `<div class="aanvraag" data-u="${a.user_id}"><div class="what">${esc(a.naam)}</div><div class="who">${esc(a.email)}, ${datumNL(new Date(a.gevraagd).toLocaleDateString("sv"))}</div>
      ${bezet?`<div class="let">Er is al een lid ${esc(bezet.naam)} met een ander mailadres (${esc(bezet.email)}). Controleer of dit klopt.</div>`:""}
      <label>Koppelen aan</label><select aria-label="Koppelen aan">${vrij.map(p=>`<option value="${p.id}" ${p===zelfde?"selected":""}>${esc(p.naam)}</option>`).join("")}<option value="" ${zelfde?"":"selected"}>Nieuw lid: ${esc(a.naam)}</option></select>
      <div class="small"><button data-ok>Goedkeuren</button>${a.afgewezen?"":'<button class="sec" data-nee>Afwijzen</button>'}</div></div>`};
  $("aanvragen").hidden=!A.length;
  $("aanvragen").innerHTML=`<strong>Aanvragen (${wacht.length})</strong>${wacht.map(kaart).join("")}${af.length?`<details><summary>Afgewezen (${af.length})</summary>${af.map(kaart).join("")}</details>`:""}<div id="aMsg" role="status"></div>`;
}
$("aanvragen").onclick=async e=>{
  const ok=e.target.dataset.ok!==undefined;if(!ok&&e.target.dataset.nee===undefined)return;
  const k=e.target.closest(".aanvraag"),a=A.find(x=>x.user_id===k.dataset.u),s=k.querySelector("select"),wie=s.value?s.selectedOptions[0].text:a.naam;
  if(ok&&s.value&&norm(wie)!==norm(a.naam)&&!confirm(`${a.naam} (${a.email}) koppelen aan ${wie}? Dit account ziet dan de kosten van ${wie}.`))return;
  if(!ok&&!confirm(`Aanvraag van ${a.naam} afwijzen? Je kunt dit later nog terugdraaien.`))return;
  e.target.disabled=true;
  const {error}=await (ok?sb.rpc("hm_keur_goed",{p_user:a.user_id,p_persoon:s.value?+s.value:null}):sb.rpc("hm_wijs_af",{p_user:a.user_id}));
  if(error){e.target.disabled=false;return meld($("aMsg"),fout(error))}
  await laadBasis();
};
function toonP(){$("pLijst").innerHTML=P.map(p=>`<div class="rec"><div style="min-width:0"><div class="what">${esc(p.naam)}</div><div class="who">${p.email?esc(p.email):"Geen mailadres"}</div>
  <span class="status ${actief.has(p.email)?"aan":""}">${actief.has(p.email)?"Account actief":p.email?"Nog geen account":"Niet gekoppeld"}</span>${p.verborgen?' <span class="status">Niet in keuzelijsten</span>':""}${rol(p)}</div></div>`).join("")||'<div class="msg">Nog geen leden.</div>'}

function resetW(){wId=null;$("wForm").reset();$("wTitel").textContent="Nieuwe wedstrijd";$("wAnnuleer").hidden=true}
function resetP(){pId=null;$("pForm").reset();$("pTitel").textContent="Nieuw lid";$("pAnnuleer").hidden=true;$("pBeheerVeld").hidden=!B||!mag("toekennen")}
$("wAnnuleer").onclick=resetW;$("pAnnuleer").onclick=resetP;

async function bewaarRij(tabel,id,rij,msg,klaar,daarna){
  const q=sb.from(tabel),{data,error}=await (id?q.update(rij).eq("id",id):q.insert(rij)).select().single();
  if(error)return meld(msg,"Opslaan mislukt. "+fout(error));
  if(!id&&tabel==="wk_wedstrijden")onthoud(data.id); // nieuwe wedstrijd staat meteen klaar bij Bedragen
  const f=daarna&&await daarna(data.id);
  klaar();await laadBasis();f?meld(msg,"Het lid is opgeslagen, maar de rol geven is mislukt. "+fout(f)):meld(msg,"Opgeslagen.",true);
}
$("wForm").onsubmit=e=>{e.preventDefault();
  const link=$("wSpond").value.trim();
  if(link&&!/^https:\/\/[a-z0-9.-]*spond[a-z0-9.-]*(\/|$)/i.test(link))return meld($("wMsg"),"Dit is geen link van Spond. Plak de hele link, beginnend met https://");
  bewaarRij("wk_wedstrijden",wId,{naam:$("wNaam").value.trim(),datum:$("wDatum").value,plaats:$("wPlaats").value.trim()||null,...($("wSpondVeld").hidden?{}:{spond_link:link||null})},$("wMsg"),resetW)};
$("pForm").onsubmit=e=>{
  e.preventDefault();
  const email=$("pEmail").value.trim().toLowerCase()||null,dubbel=email&&P.find(p=>p.email===email&&p.id!==pId);
  if(dubbel&&!confirm(`${email} is al gekoppeld aan ${dubbel.naam}. Wie met dit mailadres inlogt, ziet de kosten van allebei. Doorgaan?`))return;
  const naam=$("pNaam").value.trim(),beheer=!pId&&!!B&&mag("toekennen")&&+$("pRol").value;
  if(beheer&&!email)return meld($("pMsg"),"Vul een mailadres in. Wie deze rol heeft, heeft een account nodig.");
  if(beheer&&!magBeheer(naam,email,null,beheer))return;
  bewaarRij("wk_personen",pId,{naam,email,...(kanVerbergen()?{verborgen:$("pVerberg").checked}:{})},$("pMsg"),resetP,beheer?id=>zetBeheer(id,beheer):null);
};
async function verwijder(tabel,kolom,id,naam,klaar){
  const {count,error:f}=await sb.from("wk_kosten").select("id",{count:"exact",head:true}).eq(kolom,id);
  if(f)return alert(fout(f));
  if(!confirm(`${naam} definitief verwijderen?`+(count?` Ook ${count} ${count===1?"ingevoerd bedrag verdwijnt":"ingevoerde bedragen verdwijnen"}.`:"")))return;
  const {error}=await sb.from(tabel).delete().eq("id",id);
  if(error)return alert(fout(error));
  klaar();laadBasis();
}
// Verwijdert het lid, de bedragen en het inlogaccount
async function verwijderLid(p){
  const {count,error:f}=await sb.from("wk_kosten").select("id",{count:"exact",head:true}).eq("persoon_id",p.id);
  if(f)return alert(fout(f));
  const {data:{session}}=await sb.auth.getSession();
  const samen=p.email?P.filter(x=>x.email===p.email&&x.id!==p.id).map(x=>x.naam):[],eigen=p.email&&p.email===session?.user.email.toLowerCase();
  const weg=[count?`${count} ${count===1?"ingevoerd bedrag":"ingevoerde bedragen"}`:"",p.email&&!samen.length&&!eigen?`het inlogaccount ${p.email}, als dat er is`:""].filter(Boolean);
  if(!confirm(`${p.naam} definitief verwijderen?`+(weg.length?` Dit verdwijnt ook: ${weg.join(" en ")}.`:"")
    +(samen.length?` Het inlogaccount blijft bestaan, want ${samen.join(" en ")} ${samen.length===1?"gebruikt":"gebruiken"} hetzelfde mailadres.`:eigen?" Je eigen inlogaccount blijft bestaan.":"")+" Dit kun je niet terugdraaien. Clubrecords blijven staan."))return;
  const {data,error}=await sb.rpc("hm_verwijder_lid",{p_id:p.id});
  if(error)return alert(error.code==="PGRST202"?"Voer eerst lid-verwijderen.sql uit in Supabase. Er is nu niets verwijderd.":fout(error));
  resetP();await laadBasis();
  meld($("pMsg"),`${p.naam} is verwijderd. `+{account:"Het inlogaccount ook.",gedeeld:"Het inlogaccount blijft, want een ander lid gebruikt het ook.",bewaard:"Het inlogaccount is een beheerdersaccount en blijft bestaan.",geen:"Er was geen inlogaccount."}[data],true);
  scrollTo({top:0,behavior:"smooth"});
}
$("wLijst").onclick=e=>{
  const w=W.find(x=>x.id===+(e.target.dataset.edit||e.target.dataset.del));if(!w)return;
  if(e.target.dataset.del)return verwijder("wk_wedstrijden","wedstrijd_id",w.id,w.naam,resetW);
  wId=w.id;$("wNaam").value=w.naam;$("wDatum").value=w.datum;$("wPlaats").value=w.plaats||"";$("wSpond").value=w.spond_link||"";
  $("wTitel").textContent="Wedstrijd bewerken";$("wAnnuleer").hidden=false;$("wMsg").textContent="";scrollTo({top:0,behavior:"smooth"});
};
$("pLijst").onclick=async e=>{
  const p=P.find(x=>x.id===+(e.target.dataset.edit||e.target.dataset.del));if(!p)return;
  if(e.target.dataset.del)return verwijderLid(p);
  pId=p.id;$("pNaam").value=p.naam;$("pEmail").value=p.email||"";
  $("pTitel").textContent="Lid bewerken";$("pAnnuleer").hidden=false;$("pBeheerVeld").hidden=true;$("pRol").value="";$("pVerberg").checked=!!p.verborgen;$("pMsg").textContent="";scrollTo({top:0,behavior:"smooth"});
};
start();
