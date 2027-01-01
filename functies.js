// Venster Functies: alleen voor hoofdbeheerders. Functies met rechten, en wie er hoofdbeheerder is.
const RECHTEN=[
  ["leden","Leden","Leden en mailadressen zien, toevoegen, wijzigen en verwijderen. Ook tijden uit SwimRankings inlezen."],
  ["aanvragen","Aanvragen","Nieuwe accounts goedkeuren of afwijzen."],
  ["wedstrijden","Wedstrijden","Wedstrijden toevoegen, wijzigen en verwijderen."],
  ["bedragen","Bedragen","De kosten van alle leden zien en wijzigen."],
  ["records","Clubrecords","Clubrecords toevoegen, wijzigen en verwijderen."],
  ["backup","Back-up downloaden","Let op: in een back-up staan alle gegevens van alle leden."],
  ["gewoon","Gewone blokken op Home","Ook de eigen clubrecords, kosten en tijden op Home, naast het beheer."]
];
let H=[];
async function laadFuncties(){
  try{
    const [p,f,b,h,a]=await Promise.all([alles("wk_personen","id,naam,email"),sb.from("hm_functies").select("*").order("id"),sb.from("hm_beheerders").select("persoon_id,functie_id"),sb.rpc("hm_hoofden_lijst"),sb.rpc("wk_accounts")]);
    for(const x of [f,b,h,a])if(x.error)throw x.error;
    P=p.sort((x,y)=>x.naam.localeCompare(y.naam,"nl"));F=f.data;B=new Map(b.data.map(x=>[x.persoon_id,x.functie_id]));H=h.data;actief=new Set(a.data);
  }catch(e){$("fLijst").innerHTML=`<div class="msg">${esc(fout(e))}</div>`;return}
  toonFuncties();
}
function toonFuncties(){
  const open=new Set([...$("fLijst").querySelectorAll("details[open]")].map(d=>+d.dataset.f));
  $("fLijst").innerHTML=F.map(f=>{
    const wie=P.filter(p=>B.get(p.id)===f.id).map(p=>p.naam),aan=RECHTEN.filter(([k])=>f.rechten.includes(k)).map(([,n])=>n);
    return `<details class="box functie" data-f="${f.id}" ${open.has(f.id)?"open":""}><summary><b>${esc(f.naam)}</b><small data-sam>${aan.length?esc(aan.join(", ")):"Nog geen rechten"}</small><small>${wie.length?esc(wie.join(", ")):"Nog niemand heeft deze functie"}</small></summary>
      ${RECHTEN.map(([k,n,u])=>`<label class="schuif"><span><b>${n}</b><small>${u}</small></span><input type="checkbox" role="switch" data-r="${k}" ${f.rechten.includes(k)?"checked":""}></label>`).join("")}
      <div data-msg role="status"></div><div class="small"><button type="button" class="sec" data-naam>Naam wijzigen</button><button type="button" class="del" data-weg>Functie verwijderen</button></div></details>`}).join("");
  const mails=new Set(H.map(h=>h.email));if(R.eigenaar)mails.add(ikMail);
  const kan=P.filter(p=>p.email&&actief.has(p.email)&&!mails.has(p.email));
  $("hLijst").innerHTML=`<div class="hrij"><span><b>${R.eigenaar?"Jij":"Het eerste hoofdaccount"}</b><small>Blijft altijd hoofdbeheerder</small></span></div>`
    +H.map(h=>`<div class="hrij"><span><b>${esc(h.naam||h.email)}${h.email===ikMail?" (jij)":""}</b><small>${esc(h.email)}</small></span><button type="button" class="del" data-h="${esc(h.user_id)}">Intrekken</button></div>`).join("");
  $("hKies").innerHTML='<option value="">Kies een lid</option>'+kan.map(p=>`<option value="${p.id}">${esc(p.naam)}</option>`).join("");
  $("hKnop").disabled=true;
}
const fFout=e=>e.code==="23505"?"Er is al een functie met deze naam.":e.code==="23514"?"Een naam heeft 2 tot 40 tekens.":fout(e);
// Zonder .select() zou een geweigerde wijziging stil mislukken
async function wijzigFunctie(id,rij){const {data,error}=await sb.from("hm_functies").update(rij).eq("id",id).select();return error||(data.length?null:{message:"Dit mag alleen een hoofdbeheerder."})}
$("fForm").onsubmit=async e=>{
  e.preventDefault();const naam=$("fNaam").value.trim(),msg=$("fMsg");msg.textContent="";
  const {data,error}=await sb.from("hm_functies").insert({naam}).select().single();
  if(error)return meld(msg,fFout(error));
  $("fForm").reset();F.push(data);toonFuncties();
  const d=$("fLijst").querySelector(`[data-f="${data.id}"]`);d.open=true;d.scrollIntoView({behavior:"smooth",block:"center"});
  meld(d.querySelector("[data-msg]"),"Toegevoegd. Zet nu de rechten aan en kies daarna bij Leden wie deze functie krijgt.",true);
};
$("fLijst").onchange=async e=>{
  const k=e.target.dataset.r;if(!k)return;
  const d=e.target.closest("[data-f]"),f=F.find(x=>x.id===+d.dataset.f),msg=d.querySelector("[data-msg]"),aan=e.target.checked,n=RECHTEN.find(x=>x[0]===k)[1];
  const schuiven=[...d.querySelectorAll("[data-r]")],rechten=schuiven.filter(x=>x.checked).map(x=>x.dataset.r);
  schuiven.forEach(x=>x.disabled=true);
  const fo=await wijzigFunctie(f.id,{rechten});
  schuiven.forEach(x=>x.disabled=false);
  if(fo){e.target.checked=!aan;return meld(msg,fFout(fo))}
  f.rechten=rechten;d.querySelector("[data-sam]").textContent=RECHTEN.filter(([x])=>rechten.includes(x)).map(x=>x[1]).join(", ")||"Nog geen rechten";
  meld(msg,`${n} staat ${aan?"aan":"uit"}.`,true);
};
$("fLijst").onclick=async e=>{
  const d=e.target.closest("[data-f]"),f=d&&F.find(x=>x.id===+d.dataset.f),msg=d?.querySelector("[data-msg]");if(!f)return;
  if(e.target.dataset.naam!==undefined){
    const naam=prompt("Nieuwe naam van de functie",f.naam)?.trim();if(!naam||naam===f.naam)return;
    const fo=await wijzigFunctie(f.id,{naam});if(fo)return meld(msg,fFout(fo));
    f.naam=naam;toonFuncties();
  }else if(e.target.dataset.weg!==undefined){
    const wie=P.filter(p=>B.get(p.id)===f.id).map(p=>p.naam);
    if(!confirm(`Functie ${f.naam} verwijderen?`+(wie.length?` ${wie.join(", ")} ${wie.length===1?"wordt":"worden"} dan weer gewoon lid.`:"")))return;
    const {error}=await sb.from("hm_functies").delete().eq("id",f.id);if(error)return meld(msg,fFout(error));
    await laadFuncties();
  }
};
$("hKies").onchange=()=>{$("hKnop").disabled=!$("hKies").value;$("hMsg").textContent=""};
$("hKnop").onclick=async()=>{
  const p=P.find(x=>x.id===+$("hKies").value);if(!p)return;
  const samen=P.filter(x=>x.email===p.email&&x.id!==p.id).map(x=>x.naam);
  if(!confirm(`${p.naam} hoofdbeheerder maken? ${p.naam} kan dan alles wat jij kunt: alle gegevens wijzigen, rechten geven en intrekken, back-ups terugzetten en andere hoofdbeheerders aanwijzen.`+(samen.length?` Dit geldt voor iedereen die inlogt met ${p.email}, dus ook ${samen.join(" en ")}.`:"")))return;
  $("hKnop").disabled=true;
  const {error}=await sb.rpc("hm_maak_hoofd",{p_persoon:p.id});
  if(error){$("hKnop").disabled=false;return meld($("hMsg"),fout(error))}
  await laadFuncties();meld($("hMsg"),`${p.naam} is nu hoofdbeheerder.`,true);
};
$("hLijst").onclick=async e=>{
  const h=H.find(x=>x.user_id===e.target.dataset.h);if(!h)return;
  const ik=h.email===ikMail;
  if(!confirm(ik?"Wil je zelf stoppen als hoofdbeheerder? Je kunt dit niet zelf terugdraaien.":`${h.naam||h.email} is dan geen hoofdbeheerder meer. Doorgaan?`))return;
  e.target.disabled=true;
  const {error}=await sb.rpc("hm_wis_hoofd",{p_user:h.user_id});
  if(error){e.target.disabled=false;return meld($("hMsg"),fout(error))}
  if(ik)return location.replace("/");
  await laadFuncties();meld($("hMsg"),"Ingetrokken.",true);
};
