// Gedeeld door index.html en admin.html
const sb=supabase.createClient(CONFIG.SUPABASE_URL,CONFIG.SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const geld=new Intl.NumberFormat("nl-NL",{style:"currency",currency:"EUR"});
const euro=centen=>geld.format(centen/100).replace(/\s/g,"\u00a0");
const centen=b=>Math.round(Number(b)*100);
const MND=["januari","februari","maart","april","mei","juni","juli","augustus","september","oktober","november","december"];
const datumNL=d=>{const [j,m,dg]=d.split("-");return `${+dg} ${MND[m-1].slice(0,3)} ${j}`};
const isAdmin=async()=>{const {data,error}=await sb.rpc("is_admin");return !error&&data===true};
function meld(el,tekst,goed){el.className=goed?"ok":"err";el.textContent=tekst}
function fout(e){
  const m=(e.message||"").toLowerCase(),c=e.code||"";
  if(c==="invalid_credentials"||m.includes("invalid login"))return "Mailadres of wachtwoord klopt niet.";
  if(c==="email_not_confirmed"||m.includes("not confirmed"))return "Bevestig eerst je mailadres via de link in de mail.";
  if(m.includes("database error saving"))return "Dit mailadres is nog niet gekoppeld. Vraag een beheerder om je mailadres toe te voegen.";
  if(c==="signup_disabled"||m.includes("signups not allowed"))return "Accounts aanmaken staat nog uit. Meld dit bij de beheerder.";
  if(c==="email_address_not_authorized"||m.includes("not authorized")||m.includes("error sending"))return "De mail kon niet worden verstuurd. Meld dit bij de beheerder.";
  if(c.startsWith("over_")||m.includes("rate limit")||m.includes("security purposes"))return "Te veel pogingen. Wacht even en probeer het opnieuw.";
  if(c==="weak_password")return "Kies een sterker wachtwoord van minstens 8 tekens.";
  if(c==="same_password")return "Kies een ander wachtwoord dan je huidige.";
  if(m.includes("failed to fetch")||m.includes("load failed")||m.includes("networkerror"))return "Geen verbinding. Controleer je internet en probeer het opnieuw.";
  return "Er ging iets mis: "+e.message;
}
