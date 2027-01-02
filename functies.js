// Venster Rollen en machtigingen: voor hoofdbeheerders en voor wie de machtiging Rollen beheren heeft. In de database heten rollen hm_functies.
const GROEPEN=[
  ["Leden",[
    ["leden","Leden","Ledenlijst zien, leden toevoegen, namen wijzigen"],
    ["leden_mail","Mailadressen koppelen","Let op: geeft via een omweg ook zicht op kosten"],
    ["leden_weg","Leden verwijderen","Met inlogaccount, kan niet terug"],
    ["tijden","Tijden inlezen","Lijsten van SwimRankings"],
    ["aanvragen","Aanvragen","Nieuwe accounts goedkeuren of afwijzen"]]],
  ["Wedstrijden en records",[
    ["wedstrijden","Wedstrijden","Toevoegen, wijzigen en verwijderen"],
    ["records","Clubrecords","Toevoegen, wijzigen en verwijderen"]]],
  ["Bedragen",[
    ["bedragen_zien","Bedragen bekijken","De kosten van alle leden zien"],
    ["bedragen","Bedragen wijzigen","De kosten van alle leden invullen en wijzigen"]]],
  ["Rollen",[
    ["rollen","Rollen beheren","Rollen maken en wijzigen. Alleen door een hoofdbeheerder aan te zetten"],
    ["toekennen","Rol geven aan leden","Ziet ook de ledenlijst. Alleen door een hoofdbeheerder aan te zetten"]]],
  ["Overig",[
    ["backup","Back-up downloaden","Let op: bevat alle gegevens van alle leden"],
    ["gewoon","Gewone blokken op Home","Ook eigen clubrecords, kosten en tijden"]]]
];
const RECHTEN=GROEPEN.flatMap(g=>g[1]);
// Telt per groep en per rol wat aan staat
function tel2(d){
  const s=[...d.querySelectorAll("[data-r]")];if(!s.length)return;
  d.querySelectorAll("[data-g]").forEach(g=>{const l=[...g.querySelectorAll("[data-r]")],n=l.filter(x=>x.checked).length,t=g.querySelector("[data-tel]");t.textContent=n===l.length?"Alles aan":n?`${n} van ${l.length} aan`:"Uit";t.classList.toggle("aan",!!n)});
  const aan=GROEPEN.filter(([,l])=>l.some(([k])=>k!=="gewoon"&&d.querySelector(`[data-r=${k}]`).checked)).map(([n])=>n==="Overig"?"Back-up":n);
  d.querySelector("[data-sam]").textContent=aan.length?aan.join(", "):"Nog geen machtigingen";
}
const BIJ_LEDEN=["leden_mail","leden_weg","tijden"]; // werken alleen samen met Leden
// Zet schuifjes goed die van een ander schuifje afhangen
function pasAan(d){
  const s=k=>d.querySelector(`[data-r=${k}]`);if(!s("leden"))return;
  const zet=(x,uit)=>{x.disabled=uit||x.dataset.dicht!==undefined};
  BIJ_LEDEN.forEach(k=>{const x=s(k);if(!s("leden").checked)x.checked=false;zet(x,!s("leden").checked)});
  const z=s("bedragen_zien");
  if(s("bedragen").checked){z.checked=true;z.dataset.vanzelf="";zet(z,true)}else{if(z.dataset.vanzelf!==undefined){delete z.dataset.vanzelf;z.checked=false}zet(z,false)}
}
let H=[],uitHoofd=null; // uitHoofd blijft null zolang rollen.sql niet is uitgevoerd
const duur=m=>m===0?"Meteen bij het verlaten van de app":"Na "+[[Math.floor(m/1440),"dag","dagen"],[Math.floor(m%1440/60),"uur","uur"],[m%60,"minuut","minuten"]].filter(x=>x[0]).map(([n,e,v])=>`${n} ${n===1?e:v}`).join(" en ")+" niet gebruiken";
const minF=f=>f.uitlog_min??(f.standaard==="lid"?10080:30);
const tijdVeld=(id,m,dicht="")=>uitHoofd===null?"":`<div class="uitlog"><label for="u${id}"><b>Automatisch uitloggen</b><small data-duur>${duur(m)}</small></label><span><input id="u${id}" data-uit ${dicht} type="number" inputmode="numeric" min="0" max="43200" step="1" value="${m}"> min</span></div>`;
const hoofdMail=m=>!!m&&(H.some(h=>h.email===m)||(R.eigenaar&&m===ikMail));
async function laadFuncties(){
  try{
    const [p,f,b,h,a]=await Promise.all([alles("wk_personen","id,naam,email"),sb.from("hm_functies").select("*").order("id"),sb.from("hm_beheerders").select("persoon_id,functie_id"),R.hoofd?haalHoofden():{data:[]},sb.rpc("wk_accounts")]);
    const u=await sb.from("hm_instellingen").select("waarde").eq("sleutel","uitlog_hoofd").maybeSingle();uitHoofd=u.error?null:u.data?.waarde??30;
    for(const x of [f,b,h,a])if(x.error)throw x.error;
    P=p.sort((x,y)=>x.naam.localeCompare(y.naam,"nl"));F=f.data;B=new Map(b.data.map(x=>[x.persoon_id,x.functie_id]));H=h.data;actief=new Set(a.data);
  }catch(e){$("fLijst").innerHTML=`<div class="msg">${esc(fout(e))}</div>`;return}
  toonFuncties();
}
function toonFuncties(){
  const open=new Set([...$("fLijst").querySelectorAll("details.functie[open]")].map(d=>+d.dataset.f));
  $("fLijst").innerHTML=[...F].sort((a,b)=>(a.standaard==="lid")-(b.standaard==="lid")).map(f=>{
    if(f.standaard==="lid"){
      const n=P.filter(p=>!B.has(p.id)&&!hoofdMail(p.email)).length;
      return `<details class="box functie" name="rol" data-f="${f.id}" ${open.has(f.id)?"open":""}><summary><b>${esc(f.naam)}</b><small>Clubrecords, agenda, eigen kosten en eigen tijden</small><small>${n} ${n===1?"lid":"leden"}</small></summary>
        <p class="who" style="margin:0 0 12px">Deze rol heeft iedereen die geen andere rol heeft. Leden zien de clubrecords, de agenda en alleen hun eigen kosten en tijden. Beheer kun je hier niet aanzetten, want dan zou elk lid dat krijgen.</p>
        ${tijdVeld(f.id,minF(f))}<div data-msg role="status"></div><div class="small"><button type="button" class="sec" data-naam>Naam wijzigen</button></div></details>`}
    const wie=P.filter(p=>B.get(p.id)===f.id).map(p=>p.naam);
    const eigen=!R.hoofd&&mijnRol(f.id),vast=eigen||!magUitdelen(f),dicht=vast?"disabled":"";
    return `<details class="box functie" name="rol" data-f="${f.id}" ${open.has(f.id)?"open":""}><summary><b>${esc(f.naam)}</b><small data-sam></small><small>${wie.length?esc(wie.length>3?`${wie.slice(0,3).join(", ")} en nog ${wie.length-3}`:wie.join(", ")):"Nog niemand heeft deze rol"}</small></summary>
      ${vast?`<p class="who" style="margin:0 0 12px">${eigen?"Dit is je eigen rol.":"Deze rol heeft machtigingen die jij niet hebt."} Alleen de hoofdbeheerder kan hem aanpassen.</p>`:""}
      ${GROEPEN.map(([gn,l])=>`<details class="groep" data-g><summary><b>${gn}</b><span data-tel></span></summary>${l.map(([k,n,u])=>`<label class="schuif${BIJ_LEDEN.includes(k)?" sub":""}"><span><b>${n}</b><small>${u}</small></span><input type="checkbox" role="switch" data-r="${k}" ${f.rechten.includes(k)?"checked":""} ${vast||!(R.hoofd||k==="gewoon"||(!alleenHoofd(k)&&mag(k)))?"disabled data-dicht":""}></label>`).join("")}</details>`).join("")}
      ${tijdVeld(f.id,minF(f),dicht)}<div data-msg role="status"></div>${vast?"":'<div class="small"><button type="button" class="sec" data-naam>Naam wijzigen</button><button type="button" class="del" data-weg>Rol verwijderen</button></div>'}</details>`}).join("");
  $("fLijst").querySelectorAll("[data-f]").forEach(d=>{pasAan(d);tel2(d)});
  $("fLeden").hidden=!mag("toekennen");$("hVak").hidden=!R.hoofd;if(!R.hoofd)return;
  const kan=P.filter(p=>p.email&&actief.has(p.email)&&!hoofdMail(p.email)),nieuw=H.some(h=>"eerste" in h);
  // Zolang rollen.sql niet is uitgevoerd, staat het eerste hoofdaccount niet in de lijst en zit het vast
  $("hLijst").innerHTML=(nieuw?"":`<div class="hrij"><span><b>${R.eigenaar?"Jij":"Het eerste hoofdaccount"}</b><small>Voer eerst rollen.sql uit om dit te kunnen wijzigen</small></span></div>`)
    +H.map(h=>{
      const ik=h.email===ikMail,kan=!nieuw||H.length>1;
      return `<div class="hrij hoofd"><span><b>${esc(h.naam||h.email)}${ik?" (jij)":""}</b><small>${esc(h.email)}</small>${kan?"":"<small>Enige hoofdbeheerder. Wijs hieronder eerst een ander aan, dan kun je dit account weghalen.</small>"}</span>`
        +(kan?`<div class="small"><button type="button" class="sec" data-h="${esc(h.user_id)}">Rol intrekken</button>${nieuw?`<button type="button" class="del" data-account="${esc(h.user_id)}">Account verwijderen</button>`:""}</div>`:"")+"</div>"}).join("");
  $("hTijd").innerHTML=tijdVeld("hoofd",uitHoofd);
  $("hSam").textContent=H.map(h=>h.naam||h.email).join(", ");
  $("hKies").innerHTML='<option value="">Kies een lid</option>'+kan.map(p=>`<option value="${p.id}">${esc(p.naam)}</option>`).join("");
  $("hKnop").disabled=true;
}
const fFout=e=>e.code==="23505"?"Er is al een rol met deze naam.":e.code==="23514"?"Een naam heeft 2 tot 40 tekens.":fout(e);
// Zonder .select() zou een geweigerde wijziging stil mislukken
async function wijzigFunctie(id,rij){const {data,error}=await sb.from("hm_functies").update(rij).eq("id",id).select();return error||(data.length?null:{message:"Je rol heeft hier geen recht voor."})}
$("fForm").onsubmit=async e=>{
  e.preventDefault();const naam=$("fNaam").value.trim(),msg=$("fMsg");msg.textContent="";
  const {data,error}=await sb.from("hm_functies").insert({naam}).select().single();
  if(error)return meld(msg,fFout(error));
  $("fForm").reset();$("fNieuw").open=false;F.push(data);toonFuncties();
  const d=$("fLijst").querySelector(`[data-f="${data.id}"]`);d.open=true;d.scrollIntoView({behavior:"smooth",block:"center"});
  meld(d.querySelector("[data-msg]"),"Toegevoegd. Zet nu de machtigingen aan."+(mag("toekennen")?" Kies daarna bij Leden wie deze rol krijgt.":""),true);
};
// Geeft de minuten, of null als het geen geldig aantal is
async function zetTijd(veld,msg,oud,bewaar){
  const t=veld.value.trim(),m=/^\d{1,5}$/.test(t)?+t:NaN;
  if(!(m<=43200)){veld.value=oud;meld(msg,"Vul een heel getal in van 0 tot 43200 minuten (30 dagen).");return null}
  if(m===oud){veld.value=oud;return null}
  veld.disabled=true;const fo=await bewaar(m);veld.disabled=false;
  if(fo){veld.value=oud;meld(msg,fFout(fo));return null}
  veld.value=m;veld.closest(".uitlog").querySelector("[data-duur]").textContent=duur(m);
  meld(msg,"Opgeslagen. Geldt zodra iemand het portaal opnieuw opent.",true);return m;
}
$("hTijd").onchange=async e=>{
  const m=await zetTijd(e.target,$("hMsg"),uitHoofd,async waarde=>{const {data,error}=await sb.from("hm_instellingen").update({waarde}).eq("sleutel","uitlog_hoofd").select();return error||(data.length?null:{message:"Dit mag alleen een hoofdbeheerder."})});
  if(m!==null)uitHoofd=m;
};
$("fLijst").onchange=async e=>{
  if(e.target.dataset.uit!==undefined){
    const d=e.target.closest("[data-f]"),f=F.find(x=>x.id===+d.dataset.f),m=await zetTijd(e.target,d.querySelector("[data-msg]"),minF(f),uitlog_min=>wijzigFunctie(f.id,{uitlog_min}));
    if(m!==null)f.uitlog_min=m;return;
  }
  const k=e.target.dataset.r;if(!k)return;
  const d=e.target.closest("[data-f]"),f=F.find(x=>x.id===+d.dataset.f),msg=d.querySelector("[data-msg]"),aan=e.target.checked,n=RECHTEN.find(x=>x[0]===k)[1];
  const schuiven=[...d.querySelectorAll("[data-r]")];
  pasAan(d);const rechten=schuiven.filter(x=>x.checked&&x.dataset.vanzelf===undefined).map(x=>x.dataset.r);
  schuiven.forEach(x=>x.disabled=true);
  const fo=await wijzigFunctie(f.id,{rechten});
  schuiven.forEach(x=>{x.disabled=x.dataset.dicht!==undefined;if(fo){x.checked=f.rechten.includes(x.dataset.r);delete x.dataset.vanzelf}});pasAan(d);tel2(d);
  if(fo)return meld(msg,fFout(fo));
  f.rechten=rechten;
  meld(msg,`${n} staat ${aan?"aan":"uit"}.`,true);
};
$("fLijst").onclick=async e=>{
  const d=e.target.closest("[data-f]"),f=d&&F.find(x=>x.id===+d.dataset.f),msg=d?.querySelector("[data-msg]");if(!f)return;
  if(e.target.dataset.naam!==undefined){
    const naam=prompt("Nieuwe naam van de rol",f.naam)?.trim();if(!naam||naam===f.naam)return;
    const fo=await wijzigFunctie(f.id,{naam});if(fo)return meld(msg,fFout(fo));
    f.naam=naam;toonFuncties();
  }else if(e.target.dataset.weg!==undefined){
    const wie=P.filter(p=>B.get(p.id)===f.id).map(p=>p.naam);
    if(!confirm(`Rol ${f.naam} verwijderen?`+(wie.length?` ${wie.join(", ")} ${wie.length===1?"krijgt":"krijgen"} dan weer de rol ${lidNaam()}.`:"")))return;
    const {error}=await sb.from("hm_functies").delete().eq("id",f.id);if(error)return meld(msg,fFout(error));
    await laadFuncties();
  }
};
$("hKies").onchange=()=>{$("hKnop").disabled=!$("hKies").value;$("hMsg").textContent=""};
$("hKnop").onclick=async()=>{
  const p=P.find(x=>x.id===+$("hKies").value);if(!p)return;
  if(!hoofdVraag(p))return;
  $("hKnop").disabled=true;
  const {error}=await sb.rpc("hm_maak_hoofd",{p_persoon:p.id});
  if(error){$("hKnop").disabled=false;return meld($("hMsg"),fout(error))}
  await laadFuncties();meld($("hMsg"),`${p.naam} is nu hoofdbeheerder.`,true);
};
$("hLijst").onclick=async e=>{
  const weg=H.find(x=>x.user_id===e.target.dataset.account);if(weg)return wisAccount(weg,e.target);
  const h=H.find(x=>x.user_id===e.target.dataset.h);if(!h)return;
  const ik=h.email===ikMail;
  if(!confirm(ik?"Wil je zelf stoppen als hoofdbeheerder? Je account blijft bestaan, maar je kunt dit niet zelf terugdraaien.":`${h.naam||h.email} is dan geen hoofdbeheerder meer. Doorgaan?`))return;
  e.target.disabled=true;
  const {error}=await sb.rpc("hm_wis_hoofd",{p_user:h.user_id});
  if(error){e.target.disabled=false;return meld($("hMsg"),fout(error))}
  if(ik)return location.replace("/");
  await laadFuncties();meld($("hMsg"),"Ingetrokken.",true);
};
async function wisAccount(h,knop){
  const ik=h.email===ikMail,ander=H.filter(x=>x!==h).map(x=>x.naam||x.email).join(" en ");
  const w=prompt(`Je verwijdert het inlogaccount ${h.email}. ${ik?"Je kunt":"Die persoon kan"} daar daarna niet meer mee inloggen en dit kun je niet terugdraaien. Leden, bedragen en records blijven staan. ${ander} ${H.length>2?"blijven":"blijft"} hoofdbeheerder${ik?"; controleer eerst of inloggen daarmee lukt":""}.\n\nTyp VERWIJDEREN om door te gaan.`);
  if(w===null)return;
  if(w.trim().toUpperCase()!=="VERWIJDEREN")return meld($("hMsg"),"Er is niets verwijderd. Typ precies VERWIJDEREN.");
  knop.disabled=true;
  const {error}=await sb.rpc("hm_wis_hoofdaccount",{p_user:h.user_id});
  if(error){knop.disabled=false;return meld($("hMsg"),error.code==="PGRST202"?"Voer eerst de nieuwste rollen.sql uit in Supabase.":fout(error))}
  if(!ik){await laadFuncties();return meld($("hMsg"),"Het account is verwijderd.",true)}
  try{await sb.auth.signOut({scope:"local"})}catch(e){}
  try{Object.keys(localStorage).filter(k=>/^sb-.+-auth-token$/.test(k)||["hm-rol","hm-rechten","hm-actief"].includes(k)).forEach(k=>localStorage.removeItem(k))}catch(e){}
  location.replace("/");
}
