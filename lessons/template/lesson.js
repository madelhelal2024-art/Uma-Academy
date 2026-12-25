(()=>{
const $=(s,el=document)=>el.querySelector(s),$$=(s,el=document)=>[...el.querySelectorAll(s)];
// Sections: tabs at the top; the platform's reader shows the same list.
const secs=$$('main section'),tabs=$$('nav.tabs button'),labels=tabs.map(t=>t.textContent);
let cur=0;
function tell(){try{parent.postMessage({type:'ala-lesson',sections:labels,current:cur},'*');}catch(e){}}
function go(i){i=Math.max(0,Math.min(secs.length-1,i));cur=i;secs.forEach((s,k)=>s.classList.toggle('on',k===i));tabs.forEach((t,k)=>{t.classList.toggle('on',k===i);if(k===i){t.classList.add('seen');t.scrollIntoView({block:'nearest',inline:'center'});}});window.scrollTo({top:0});tell();}
tabs.forEach((t,k)=>t.addEventListener('click',()=>go(k)));
document.addEventListener('click',e=>{if(e.target.closest('[data-next]'))go(cur+1);if(e.target.closest('[data-prev]'))go(cur-1);});
addEventListener('message',e=>{if(e.source!==parent||!e.data)return;if(e.data.type==='ala-go')go(+e.data.index||0);if(e.data.type==='ala-host')document.body.classList.add('hosted');if(e.data.type==='ala-hello')tell();});
go(0);
// Recitation: Mohamed Siddiq Al-Minshawi (Murattal), the whole surah in one
// file, played by verse or by word from its word timings.
// Word timings come with the lesson; a lesson built offline fetches them
// from the Quran.com audio service (reciter 9: Al-Minshawi, Murattal).
let T=__TIMINGS__;
const audio=new Audio();audio.preload='none';
function useTimings(t){T=t;audio.src=T.url;}
if(T)useTimings(T);
async function timings(){
 if(T)return T;
 const r=await fetch('https://api.qurancdn.com/api/qdc/audio/reciters/9/audio_files?chapter=__SURAH__&segments=true');
 const f=(await r.json()).audio_files[0],v={};
 for(const x of f.verse_timings){v[+x.verse_key.split(':')[1]]=[x.timestamp_from,x.timestamp_to,x.segments.map(s=>[+s[0],+s[1],+s[2]])];}
 useTimings({url:f.audio_url,v});return T;}
let stopAt=0,raf=0,btn=null,follow=false;
function clear(){$$('.live').forEach(x=>x.classList.remove('live'));if(btn)btn.classList.remove('playing');}
function stop(){audio.pause();cancelAnimationFrame(raf);clear();btn=null;follow=false;}
// While a verse or the surah plays, the word being recited lights up.
function tick(){const ms=audio.currentTime*1000;
 if(follow&&T)for(const v in T.v){T.v[v][2].forEach((s,i)=>{const on=ms>=s[1]&&ms<s[2];$$('[data-verse-box="'+v+'"] .w[data-i="'+(i+1)+'"]').forEach(w=>w.classList.toggle('live',on));});}
 if(ms>=stopAt){stop();return;}
 raf=requestAnimationFrame(tick);}
function play(from,to,b,f){stop();btn=b||null;if(btn)btn.classList.add('playing');follow=!!f;stopAt=to;
 const start=()=>{audio.currentTime=from/1000;audio.play().then(()=>{raf=requestAnimationFrame(tick);}).catch(()=>{stop();alert('The recitation needs an internet connection.');});};
 if(audio.readyState>=1)start();else{audio.addEventListener('loadedmetadata',start,{once:true});audio.load();}}
document.addEventListener('click',async e=>{
 if(!e.target.closest('.say-word,.say-verse,[data-surah]'))return;
 try{await timings();}catch(x){alert('The recitation needs an internet connection.');return;}
 const w=e.target.closest('.say-word');
 // A tapped word recites its whole verse (single-word cuts are not clean),
 // the words lighting up as they are read; tapping again stops.
 if(w){const v=+w.dataset.v;if(!T.v[v])return;if(btn===w){stop();return;}play(T.v[v][0],T.v[v][1],w,true);return;}
 const vb=e.target.closest('.say-verse');
 if(vb){const v=+vb.dataset.v;if(btn===vb){stop();return;}play(T.v[v][0],T.v[v][1],vb,true);return;}
 const sb=e.target.closest('[data-surah]');
 if(sb){if(btn===sb){stop();return;}const last=Math.max(...Object.keys(T.v).map(Number));play(0,T.v[last][1],sb,true);}
});
// Listening to an explanation, in the device's own voice: English and
// Arabic parts each in their language.
const synth=window.speechSynthesis;
if(!synth)$$('.speak').forEach(b=>b.remove());
document.addEventListener('click',e=>{const b=e.target.closest('.speak');if(!b||!synth)return;
 if(b.classList.contains('on')){synth.cancel();b.classList.remove('on');return;}
 synth.cancel();$$('.speak.on').forEach(x=>x.classList.remove('on'));
 const parts=b.dataset.say.match(/[\u0600-\u06FF][\u0600-\u06FF\s،]*|[^\u0600-\u06FF]+/g)||[];
 const said=parts.map(t=>t.trim()).filter(t=>/[\p{L}\p{N}]/u.test(t));
 if(!said.length)return;b.classList.add('on');
 said.forEach((t,i)=>{const u=new SpeechSynthesisUtterance(t);u.lang=/[\u0600-\u06FF]/.test(t)?'ar-SA':'en-GB';u.rate=.95;if(i===said.length-1){u.onend=()=>b.classList.remove('on');u.onerror=u.onend;}synth.speak(u);});});
// Multiple choice with instant feedback and a score per quiz.
function score(q){if(!q)return;const all=$$('.mcq',q),done=all.filter(m=>m.dataset.done),ok=done.filter(m=>m.dataset.done==='ok');$('.got',q).textContent=ok.length;$('.of',q).textContent=all.length;}
$$('.quiz').forEach(score);
document.addEventListener('click',e=>{const o=e.target.closest('.opt');if(!o)return;const m=o.closest('.mcq');if(m.dataset.done)return;const a=+m.dataset.answer,i=+o.dataset.i;const opts=$$('.opt',m);opts.forEach(x=>x.disabled=true);opts[a].classList.add('right');const fb=$('.fb',m);if(i===a){m.dataset.done='ok';fb.textContent='✓ Correct';fb.className='fb ok';}else{o.classList.add('wrong');m.dataset.done='no';fb.textContent='✗ Not quite. The correct answer is highlighted.';fb.className='fb no';}score(m.closest('.quiz'));});
document.addEventListener('click',e=>{const r=e.target.closest('.reset');if(!r)return;const q=r.closest('.quiz');$$('.mcq',q).forEach(m=>{delete m.dataset.done;$$('.opt',m).forEach(x=>{x.disabled=false;x.classList.remove('right','wrong');});const fb=$('.fb',m);fb.textContent='';fb.className='fb';});score(q);q.scrollIntoView({behavior:'smooth'});});
// Classification and fill-in exercises.
const norm=s=>s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'').replace(/[ٱأإآ]/g,'ا').replace(/ى/g,'ي').trim();
document.addEventListener('click',e=>{const c=e.target.closest('.classify .check');if(!c)return;const box=c.closest('.classify');let ok=0;const rows=$$('.cls-row',box);rows.forEach(r=>{const v=$('select',r).value,m=$('.mark',r);if(v===r.dataset.key){ok++;m.textContent='✓';m.className='mark ok';}else{const o=[...$('select',r).options].find(x=>x.value===r.dataset.key);m.textContent='✗ '+(o?o.textContent:r.dataset.key);m.className='mark no';}$('select',r).disabled=true;});c.disabled=true;c.hidden=true;$('.cls-score',box).textContent=ok+' / '+rows.length;});
document.addEventListener('click',e=>{const c=e.target.closest('.check-fill,.show-fill');if(!c)return;const box=c.closest('.fill');$$('input',box).forEach(i=>{const m=i.nextElementSibling;if(c.classList.contains('show-fill')){i.value=i.dataset.key;m.textContent='';return;}const ok=norm(i.value)===norm(i.dataset.key);m.textContent=ok?'✓':'✗ '+i.dataset.key;m.className='mark '+(ok?'ok':'no');i.disabled=true;});c.disabled=true;c.hidden=true;});
// Results go to the reader page around the lesson (when there is one), which
// keeps them for the learner, their teacher and their parent.
const report=(part,got,of)=>{try{if(window.parent!==window)window.parent.postMessage({ala:'score',part,got,of},'*');}catch(x){}};
document.addEventListener('click',e=>{const o=e.target.closest('.opt');if(!o)return;const q=o.closest('.quiz');if(!q)return;const all=$$('.mcq',q),done=all.filter(m=>m.dataset.done);if(all.length&&done.length===all.length)report('quiz'+$$('.quiz').indexOf(q),done.filter(m=>m.dataset.done==='ok').length,all.length);});
document.addEventListener('click',e=>{const c=e.target.closest('.classify .check');if(!c)return;const box=c.closest('.classify'),rows=$$('.cls-row',box);report('cls'+$$('.classify').indexOf(box),rows.filter(r=>$('.mark',r).classList.contains('ok')).length,rows.length);});
document.addEventListener('click',e=>{const c=e.target.closest('.check-fill');if(!c)return;const box=c.closest('.fill'),ins=$$('input',box);report('fill'+$$('.fill').indexOf(box),ins.filter(i=>i.nextElementSibling&&i.nextElementSibling.classList.contains('ok')).length,ins.length);});
// Flash cards and the i'rab self-test.
document.addEventListener('click',e=>{const c=e.target.closest('.card');if(c)c.classList.toggle('flip');const ir=e.target.closest('.hide-irab .irab');if(ir)ir.classList.toggle('show');});
$$('.toggle input').forEach(t=>t.addEventListener('change',()=>{const s=t.closest('section');s.classList.toggle('hide-irab',t.checked);$$('.irab',s).forEach(x=>x.classList.remove('show'));}));
})();
