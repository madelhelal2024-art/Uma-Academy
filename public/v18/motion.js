
(()=>{'use strict';
 const root=document.documentElement, reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const track=document.createElement('div');track.className='ala-scroll-track';track.setAttribute('aria-hidden','true');
 const fill=document.createElement('div');fill.className='ala-scroll-fill';track.append(fill);document.body.append(track);
 // The announcement bar: closed by the visitor until its messages change.
 const ticker=document.querySelector('.ala-ticker');
 if(ticker){const key='ala-ticker-closed';try{if(localStorage.getItem(key)===ticker.dataset.ticker)ticker.remove()}catch{}
  ticker.querySelector('.tk-close')?.addEventListener('click',()=>{try{localStorage.setItem(key,ticker.dataset.ticker)}catch{}ticker.classList.add('tk-closing');setTimeout(()=>ticker.remove(),320)})}
 let observer=null, frame=0;
 function scrollState(){const y=window.scrollY||0, max=Math.max(1,root.scrollHeight-window.innerHeight);fill.style.transform='scaleX('+Math.min(1,Math.max(0,y/max))+')';document.querySelector('.header')?.classList.toggle('ala-scrolled',y>16);frame=0}
 function onScroll(){if(!frame)frame=requestAnimationFrame(scrollState)}
 window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('resize',onScroll,{passive:true});
 function enhancePage(){
  if(observer)observer.disconnect();
  root.classList.toggle('ala-motion',!reduced.matches);
  const active=document.querySelector('main .page.active');if(!active)return;
  active.querySelectorAll('.ala-enter,.ala-reveal,.ala-visible').forEach(e=>{e.classList.remove('ala-enter','ala-reveal','ala-visible');e.style.removeProperty('--ala-delay')});
  if(reduced.matches||!('IntersectionObserver' in window)){onScroll();return}
  const hero=active.querySelector('.ala-hero-grid,.course-hero-inner,.hero-grid');
  if(hero){
   // The hero's text arrives line by line, the picture after it.
   const copy=hero.firstElementChild, parts=copy&&copy.children.length>1?Array.from(copy.children):[];
   const lines=[...parts,...Array.from(hero.children).slice(parts.length?1:0)];
   lines.forEach((e,i)=>{e.classList.add('ala-enter');e.style.setProperty('--ala-delay',Math.min(i*120,600)+'ms')});
   typeAccent(hero);
  }
  floatIcons(active);
  // The bar under a title follows the title: centred or at the start.
  active.querySelectorAll('.heading h2').forEach(h=>h.classList.toggle('ala-h-center',getComputedStyle(h).textAlign==='center'));
  countSteps(active);
  const groups=Array.from(active.children).filter(e=>!e.classList.contains('ala-hero')&&!e.classList.contains('course-hero')&&!e.classList.contains('hero'));
  observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('ala-visible');observer.unobserve(entry.target)}}),{threshold:0,rootMargin:'0px 0px -20px 0px'});
  groups.forEach(section=>{
   // Animate headings and individual cards rather than hiding an entire long section.
   const items=Array.from(section.querySelectorAll('.heading,.ala-card,.course-card,.q9-card,.v15-card,.ref-option,.card.plan,.card,.step,.ref-benefits .wrap>div,.ala-cta,.ref-cta')).filter((e,_,all)=>!all.some(p=>p!==e&&p.contains(e)));
   const targets=items.length?items:[section];
   targets.forEach((e,i)=>{if(e.getBoundingClientRect().top<window.innerHeight-20)return;e.classList.add('ala-reveal');e.style.setProperty('--ala-delay',Math.min(i%4*65,195)+'ms');observer.observe(e)})
  });
  onScroll();
 }
 // The highlighted words of the hero title are typed once, with a blinking
 // caret; screen readers get the whole title at once. The untyped letters
 // stay in place, transparent, so the title never changes size and nothing
 // on the page moves while it types (no layout shift).
 function typeAccent(hero){
  const acc=hero.querySelector('h1 .accent');if(!acc||acc.dataset.typed)return;
  const full=acc.textContent;acc.dataset.typed='1';
  acc.innerHTML='<span class="ala-sr"></span><span class="ala-tw" aria-hidden="true"><span class="ala-typed"></span><span class="ala-caret"></span><span class="ala-rest"></span></span>';
  acc.firstChild.textContent=full;
  const typed=acc.querySelector('.ala-typed'),rest=acc.querySelector('.ala-rest'),chars=Array.from(full);let n=0;
  rest.textContent=full;
  setTimeout(function tick(){n++;typed.textContent=chars.slice(0,n).join('');rest.textContent=chars.slice(n).join('');if(n<chars.length)setTimeout(tick,45);else acc.classList.add('ala-typed-done')},600);
 }
 // Small icons drift gently, each a little out of step with the next.
 function floatIcons(active){active.querySelectorAll('.ref-benefits .line-icon,.ref-option svg').forEach((e,i)=>{e.classList.add('ala-float');e.style.setProperty('--ala-float-delay',(i%4)*-1.1+'s')})}
 // Step numbers (01, 02, 03) count up when they come into view.
 function countSteps(active){
  const steps=active.querySelectorAll('.step');if(!steps.length)return;
  const io=new IntersectionObserver(es=>es.forEach(en=>{if(!en.isIntersecting)return;io.unobserve(en.target);const el=en.target,end=parseInt(el.textContent,10);if(!(end>0))return;const pad=el.textContent.trim().length;let v=0;const t=setInterval(()=>{v++;el.textContent=String(v).padStart(pad,'0');if(v>=end)clearInterval(t)},Math.max(60,420/end))}),{threshold:.6});
  steps.forEach(s=>io.observe(s));
 }
 window.addEventListener('hashchange',()=>requestAnimationFrame(enhancePage));
 reduced.addEventListener?.('change',enhancePage);
 document.addEventListener('change',e=>{const plan=e.target.closest('.plan');if(!plan||reduced.matches)return;const price=plan.querySelector('.price');if(price){price.classList.remove('ala-price-changed');void price.offsetWidth;price.classList.add('ala-price-changed')}});
 document.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>d.classList.toggle('ala-detail-motion',d.open&&!reduced.matches)));
 enhancePage();
})();
