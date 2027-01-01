/* AI + tech news board. Top stories and dates: stories.json, written in our own words and checked by hand.
   The other bars are read live by the browser; a source that is down says so, old data is never shown as new. */
(function(){
"use strict";
var $=function(id){return document.getElementById(id)}, Q=new URLSearchParams(location.search);
if(Q.has("stream")) document.body.classList.add("stream");
var still=matchMedia("(prefers-reduced-motion:reduce)").matches;
var LANES=[
 {id:"talk",  name:"Developers",   c:"#ffd23e", px:150},
 {id:"models",name:"Top AI models", c:"#8fd3ff", px:130},
 {id:"vers",  name:"New versions",  c:"#ffab8a", px:120},
 {id:"status",name:"Is it down?",   c:"#9be3b0", px:110},
 {id:"dates", name:"Coming up",     c:"#d9c2ff", px:110}
];
var data={},HN=[]; // HN: most discussed headlines, mixed in with the hand-checked stories so the top never runs dry
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return "&#"+c.charCodeAt(0)+";"})}
function item(a,b){return "<span><b>"+esc(a)+"</b>"+(b?"<i>"+esc(b)+"</i>":"")+"</span>"}
function num(n){return n>=1e6?(n/1e6).toFixed(1)+" million":n>=1e3?Math.round(n/1e3)+" thousand":String(n)}
function ago(t){var m=Math.max(0,Math.round((Date.now()-t)/6e4));return m<90?m+" min ago":m<2880?Math.round(m/60)+" hours ago":Math.round(m/1440)+" days ago"}
function get(u){var c=new AbortController(),t=setTimeout(function(){c.abort()},15000);
 return fetch(u,{signal:c.signal,cache:"no-store"}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()}).finally(function(){clearTimeout(t)})}

/* ---- scrolling bars: one pass of the text, then the newest text is put in before the next pass ---- */
LANES.forEach(function(L){
 var el=document.createElement("div");el.className="lane";el.style.setProperty("--c",L.c);
 el.innerHTML="<h2>"+esc(L.name)+"</h2><div class='win'><div class='trk'></div></div>";$("lanes").appendChild(el);
 var win=el.querySelector(".win"),trk=el.querySelector(".trk"),n=0;
 (function pass(){
  var html=(data[L.id]||[item("Loading")]).slice();
  if(still){trk.innerHTML=html[n++%html.length];setTimeout(pass,8000);return}
  trk.innerHTML=html.join("");
  var one=trk.scrollWidth,copies=Math.max(1,Math.ceil(win.clientWidth/Math.max(one,1)));
  trk.innerHTML=new Array(copies+2).join(html.join(""));
  var k=win.clientWidth/1586||1; // same apparent speed at every size
  var a=trk.animate([{transform:"translate3d(0,0,0)"},{transform:"translate3d(-"+one+"px,0,0)"}],{duration:data[L.id]?one/(L.px*k)*1000:1500,easing:"linear"});
  a.onfinish=pass;
 })();
});

/* ---- live sources ---- */
var TECH=/\b(ai|a\.i\.|llms?|gpt\S*|claude|gemini|openai|anthropic|codex|opus|sonnet|qwen|llama|mistral|deepseek|copilot|agents?|models?|nvidia|gpus?|cpus?|chips?|apple|google|microsoft|android|iphone|linux|windows|macos|github|git|python|rust|javascript|typescript|sql|postgres|sqlite|compiler|kernel|browser|chrome|firefox|open.?source|software|app|apps|api|data|database|security|vulnerability|breach|hack\S*|malware|privacy|encryption|robots?|optimus|quantum|semiconductor|startup|programming|code|coding|firmware|localhost|server|cloud|aws|phone|customer account)\b/i;
var SKIP=/\b(nsfw|porn|sex|suicide|murder|shooting|bomb|piracy|torrent)\b|anna.s archive/i;
function hn(){return get("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40").then(function(j){
 var r=j.hits.filter(function(h){return h.points>=20&&TECH.test(h.title)&&!SKIP.test(h.title)}).sort(function(a,b){return b.points-a.points}).slice(0,12);
 if(!r.length)throw 0;
 HN=r.slice(0,4).map(function(h){return {t:"Most discussed",big:String(h.points),head:h.title,why:h.points+" votes and "+h.num_comments+" comments from developers on Hacker News"+(h.url?", linking to "+new URL(h.url).hostname.replace(/^www\./,""):"")+".",src:"Hacker News, headline as posted"}});
 data.talk=r.map(function(h){return item(h.title,h.points+" points on Hacker News")})})}
var KIND={"automatic-speech-recognition":"speech to text","any-to-any":"text, sound and pictures","image-text-to-text":"reads text and pictures","text-to-video":"makes video","image-to-video":"turns pictures into video","text-to-speech":"text to speech","text-generation":"writes text","text-to-image":"makes pictures","image-to-image":"edits pictures","audio-to-audio":"edits sound"};
function hf(){return get("https://huggingface.co/api/models?sort=trendingScore&limit=15").then(function(j){
 var r=j.filter(function(m){return KIND[m.pipeline_tag]&&!/uncensored|abliterat|nsfw|gguf/i.test(m.id)}).slice(0,10);
 if(!r.length)throw 0;
 data.models=r.map(function(m,i){var p=m.id.split("/");return item("#"+(i+1)+" "+p[1],KIND[m.pipeline_tag]+", from "+p[0]+", "+num(m.downloads)+" downloads in 30 days")})})}
var REPOS=[["ollama/ollama","Ollama"],["microsoft/vscode","VS Code"],["pytorch/pytorch","PyTorch"],["huggingface/transformers","Transformers"],["home-assistant/core","Home Assistant"],["nodejs/node","Node.js"]];
function gh(){return Promise.all(REPOS.map(function(r){return get("https://api.github.com/repos/"+r[0]+"/releases?per_page=10").then(function(j){
  var x=j.find(function(z){return !z.prerelease&&!z.draft&&!/alpha|beta|rc|nightly/i.test(z.tag_name)});
  return x&&{n:r[1],v:x.tag_name.replace(/^v/,""),t:Date.parse(x.published_at)}}).catch(function(){return null})})).then(function(a){
 a=a.filter(Boolean).sort(function(x,y){return y.t-x.t});if(!a.length)throw 0;
 data.vers=a.map(function(x){return item(x.n+" "+x.v,ago(x.t))})})}
var ST=[["ChatGPT and OpenAI","https://status.openai.com"],["Claude","https://status.claude.com"],["GitHub","https://www.githubstatus.com"]];
function st(){return Promise.all(ST.map(function(s){return get(s[1]+"/api/v2/summary.json").then(function(j){
  var inc=(j.incidents||[])[0];
  return item(s[0]+": "+(j.status.indicator==="none"?"no problems reported":j.status.description),inc?inc.name:"")}).catch(function(){return item(s[0]+": status page not answering")})})).then(function(a){data.status=a})}
function load(fn,id,min){(function go(){fn().catch(function(){data[id]=[item("This source is not answering right now","trying again")]}).then(function(){
  $("upd").textContent="Checked "+new Date().toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/New_York"})+" ET";setTimeout(go,min*6e4)})})()}
load(hn,"talk",5);load(hf,"models",20);load(gh,"vers",30);load(st,"status",3); // GitHub allows 60 reads an hour per address; this uses 12

/* ---- top stories ---- */
var S=[],si=0,HOLD=14000;
function dates(j){var today=Date.parse(new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"}));
 var a=j.dates.map(function(d){return {d:Math.round((Date.parse(d.at)-today)/864e5),x:d}}).filter(function(o){return o.d>=0});
 data.dates=a.length?a.map(function(o){return item(o.d===0?"Today":o.d===1?"Tomorrow":"In "+o.d+" days",o.x.text)}):[item("No dates listed")]}
function stories(){return get("stories.json").then(function(j){S=j.stories;dates(j)})}
/* hand-checked stories stay up for 5 days; then only the live ones are left */
function line(){var cut=Date.now()-5*864e5,a=S.filter(function(s){return Date.parse(s.on)>cut}),o=[];
 for(var i=0;i<Math.max(a.length,HN.length);i++){if(a[i])o.push(a[i]);if(HN[i])o.push(HN[i])}return o}
function day(d){return new Date(d+"T12:00:00Z").toLocaleDateString("en-US",{month:"long",day:"numeric",timeZone:"UTC"})}
function show(){var L=line();if(L.length){var s=L[si++%L.length];
  $("big").textContent=s.big;$("big").className=s.big.length>5?"long":"";$("tag").textContent=s.t||day(s.on);$("head").textContent=s.head;$("head").className=s.head.length>70?"long":"";$("why").textContent=s.why;$("src").textContent="Source: "+s.src;
  if(!still)$("bar").animate([{transform:"scaleX(0)"},{transform:"scaleX(1)"}],{duration:HOLD,easing:"linear"})}
 setTimeout(show,L.length?HOLD:500)}
stories().catch(function(){}).then(show);setInterval(function(){stories().catch(function(){})},6e5);
function clk(){$("clk").textContent=new Date().toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/New_York"})+" ET"}
clk();setInterval(clk,1000);
})();
