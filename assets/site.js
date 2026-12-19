(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const root = document.documentElement, desk = $("#main"), tasks = $("#tasks");
  const win = new Map(), closed = new Set();
  const narrow = matchMedia("(max-width:760px), (max-height:530px)");
  const labels = new Map(all("#main > [data-title]").map(s => [s.id,s.dataset.title]));
  const menu = $("#menu"), startMenu = $("#start-menu"), clock = $("#clock");
  const historyList = [], signalDelay = 5000;
  let booting = true, index = -1, z = 1, active = null, gesture, lastMenu, timer, alertTimer, audio;
  let motion = read("motion") !== "off", sound = false, currentSlide = 0;
  function read(key) { try { return localStorage.getItem("pk-xp-"+key); } catch { return null; } }
  function store(key, value) { try { localStorage.setItem("pk-xp-"+key,value); } catch {} }
  function node(type, cls, text) {
    const n = document.createElement(type);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function icon(name) {
    if(name === "pc"){
      const img = node("img","ico");
      img.alt = ""; img.src = $(".welcome img").getAttribute("src");
      return img;
    }
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.classList.add("ico"); svg.setAttribute("aria-hidden","true");
    const use = document.createElementNS(svg.namespaceURI,"use");
    use.setAttribute("href","#i-"+name); svg.append(use);
    return svg;
  }
  function link(id, text = labels.get(id), pic = "") {
    const a = node("a","",text); a.href = "#"+id;
    if(pic) a.prepend(icon(pic));
    return a;
  }
  function action(id, text, pic = "") {
    const btn = node("button","",text); btn.dataset.action = id;
    if(pic) btn.prepend(icon(pic));
    return btn;
  }
  function notice(message) {
    $("#notice").textContent = message;
    clearTimeout(alertTimer);
    alertTimer = setTimeout(() => $("#notice").textContent = "",3400);
  }
  function animate(el, steps, time=170) {
    if(motion && el.animate) el.animate(steps,{duration:time,easing:"ease-out"});
  }
  function chime() {
    if(!sound) return;
    try{
      audio ||= new AudioContext();
      if(audio.state === "suspended") audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), now = audio.currentTime;
      o.frequency.value = 660;
      g.gain.setValueAtTime(.045,now); g.gain.exponentialRampToValueAtTime(.0001,now+.14);
      o.connect(g); g.connect(audio.destination); o.start(); o.stop(now+.15);
    } catch { sound=false; notice("Sound is unavailable in this browser."); }
  }
  all("[data-pic]").forEach(e => e.prepend(icon(e.dataset.pic)));

  // Preserve the original documents and their link targets, even when opened offline.
  for(const [id,title] of labels){
    const view = document.getElementById(id);
    const el = node("section","window"); el.hidden=true; el.tabIndex=-1;
    el.setAttribute("aria-label",title); el.dataset.window=id;
    const bar = $("#chrome").content.firstElementChild.cloneNode(true);
    $(".caption",bar).append(icon(view.dataset.icon),node("span","",title));
    const task = node("button"); task.hidden=true; task.dataset.task=id; task.title=title;
    task.setAttribute("aria-label",title); task.append(icon(view.dataset.icon),node("span","",title));
    const status = $("#statusbar").content.firstElementChild.cloneNode(true);
    $("[data-pic]",status).prepend(icon("desktop"));
    $("span",status).textContent = id==="top"?"6 objects":id==="work"?"9 practice areas":title;
    view.replaceWith(el);
    el.append(bar);
    if(id !== "top"){
      const nav = node("div","child-nav");
      nav.append(link("top","My Portfolio","pc"));
      if(view.matches(".full-study")) nav.append(link("work","QA Expertise","expertise"));
      else if(id!=="profile") nav.append(link("profile","My Résumé","resume"));
      if(id!=="contact") nav.append(link("contact","Contact Me","mail"));
      el.append(nav);
      view.classList.add("document"); view.tabIndex=0;
    }
    el.append(view,status); tasks.append(task);
    win.set(id,{el,bar,view,status,task,id,placed:false});
  }
  function clamp(n,low,high){ return Math.max(low,Math.min(high,n)); }
  function place(w, reset=false) {
    const el=w.el;
    // Mobile windows are constrained by CSS on all four sides. A measurement taken
    // before a browser toolbar settles must never become a permanent pixel offset.
    if(narrow.matches){
      for(const prop of ["left","top","width","height"])el.style.removeProperty(prop);
      w.placed=false;
      return;
    }
    if(el.classList.contains("max")) return;
    const W=desk.clientWidth, H=desk.clientHeight;
    const home=w.id==="top", fresh=reset||!w.placed;
    const delta=(Array.from(labels.keys()).indexOf(w.id)%4)*15;
    const preferredWidth=home?clamp(W*.67,878,1000):w.id==="work"?811:732;
    const preferredHeight=home?clamp(H*.82,H<641?521:588,675):w.id==="work"?clamp(H*.87,610,678):w.id==="contact"||w.id==="bin"?478:585;
    const width=Math.min(W-24,fresh?preferredWidth:el.offsetWidth,home&&W>=990?W-216:W);
    const height=Math.min(H-24,fresh?preferredHeight:el.offsetHeight);
    const left=fresh?(W-width)/2+(home?0:delta+5):el.offsetLeft;
    const top=fresh?(H-height)/2+(home?0:delta-9):el.offsetTop;
    Object.assign(el.style,{width:Math.round(width)+"px",height:Math.round(height)+"px",
      left:Math.round(clamp(left,0,W-width))+"px",top:Math.round(clamp(top,0,H-height))+"px"});
    w.placed=true;
  }
  function syncPanes(){
    const home=win.get("top");
    if(home.el.hidden)return;
    const small=home.el.clientWidth<=690;
    const side=$("#folders");
    if(!small)side.classList.remove("mobile-visible");
    $("[data-action=folders]").setAttribute("aria-pressed",small?side.classList.contains("mobile-visible"):!side.hidden);
  }
  function updateTasks() {
    const only=active?.id;
    win.forEach(w=>{
      const top=w.id===only;
      w.task.classList.toggle("active",top); w.el.classList.toggle("active",top);
      w.task.setAttribute("aria-pressed",String(top));
      w.el.inert=narrow.matches&&!top;
      w.el.classList.toggle("printing",top);
    });
    $("#surface").classList.toggle("busy",!!active);
    $("#shortcuts").inert=!!active&&narrow.matches;
    $("#display").inert=!!active&&narrow.matches;
    $("[data-action=back]").disabled=index<=0;
    $("[data-action=forward]").disabled=index>=historyList.length-1;
    syncPanes();
  }
  function address(id){
    if(booting)return;
    const dest=document.body.dataset.initial==="desktop"&&(!id||id==="top")
      ?location.pathname+location.search:"#"+(id||"desktop");
    if(location.hash===dest||(!location.hash && id===document.body.dataset.initial))return;
    try { window.history.replaceState(null,"",dest); } catch {}
  }
  function raise(w,remember=true,focus=false){
    if(active!==w){ w.el.style.zIndex=String(++z); active=w; }
    if(remember && historyList[index]!==w.id){
      historyList.splice(++index); historyList.push(w.id);
    }
    address(w.id); updateTasks();
    if(focus) w.el.focus({preventScroll:true});
    const bounds=w.task.getBoundingClientRect(),area=tasks.getBoundingClientRect();
    if(bounds.right>area.right)tasks.scrollLeft+=bounds.right-area.right;
    if(bounds.left<area.left)tasks.scrollLeft-=area.left-bounds.left;
  }
  function openView(id,remember=true,focus=true){
    const w=win.get(id);
    if(!w)return;
    dismiss();
    $("#folders").classList.remove("mobile-visible");
    if (closed.delete(id)) updateBin();
    if(w.task.hidden){ tasks.append(w.task); w.task.hidden=false; }
    const entering=w.el.hidden; w.el.hidden=false;
    if(entering)place(w);
    raise(w,remember,focus);
    if(entering) {
      animate(w.el,[{opacity:.25,transform:"translateY(14px) scale(.97)"},{opacity:1,transform:"none"}]);
      if(focus)chime();
    }
  }
  function topVisible(){
    return [...win.values()].filter(w=>!w.el.hidden).sort((a,b)=>Number(b.el.style.zIndex)-Number(a.el.style.zIndex))[0];
  }
  function updateBin(){
    const list=$("#closed"); list.replaceChildren();
    $("#bin-empty").textContent=closed.size?"Select a window to reopen it.":"The Recycle Bin is empty. Closed portfolio windows will appear here until you reload this page.";
    for(const id of closed){
      const b=action("recover","Restore "+labels.get(id),win.get(id).view.dataset.icon);
      b.dataset.restore=id;list.append(b);
    }
  }
  function hide(w,close=false){
    if(!w)return;
    w.el.hidden=true;
    if(close) {
      w.task.hidden=true;w.placed=false;
      if(w.id!=="bin"){closed.add(w.id);updateBin();}
    }
    const next=topVisible();
    if(next)raise(next,true,true);
    else {active=null;updateTasks();address(null);$("#start").focus({preventScroll:true});}
  }
  let savedDesktop=[];
  function desktop(){
    const visible=[...win.values()].filter(w=>!w.el.hidden).sort((a,b)=>+a.el.style.zIndex - +b.el.style.zIndex);
    if(visible.length){
      savedDesktop=visible.map(w=>w.id);
      visible.forEach(w=>w.el.hidden=true);active=null;address(null);updateTasks();
      $("#shortcuts a").focus({preventScroll:true});
    } else {
      const toRestore=savedDesktop.filter(id=>!win.get(id).task.hidden);
      if(!toRestore.length){
        notice("Select a desktop icon to open a window.");
        return;
      }
      toRestore.forEach(id=>openView(id,true,false));
    }
  }
  function maximize(w){
    const max=w.el.classList.toggle("max");
    const b=$("[data-action=max]",w.el);
    b.title=max?"Restore":"Maximize"; b.setAttribute("aria-label",b.title);
    if(!max)place(w);syncPanes();
  }
  function toggleFolders(){
    const side=$("#folders");
    if(win.get("top").el.clientWidth<=690){side.hidden=false;side.classList.toggle("mobile-visible");}
    else side.hidden=!side.hidden;
    syncPanes();
  }
  // Some mobile browsers resize only the visual viewport when their controls
  // or keyboard appear. Respect pinch zoom instead of chasing its dimensions.
  const viewport=window.visualViewport;
  function fitViewport(){
    if(!narrow.matches || (viewport && Math.abs(viewport.scale-1)>.02)){
      root.style.removeProperty("--visible-height");
      return;
    }
    const height=viewport?.height||window.innerHeight;
    if(height>0)root.style.setProperty("--visible-height",Math.floor(height)+"px");
  }
  let fitFrame=0;
  function queueFit(){
    if(fitFrame)return;
    fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitViewport();});
  }
  viewport?.addEventListener("resize",queueFit);
  window.addEventListener("pageshow",queueFit);
  window.addEventListener("orientationchange",queueFit);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)queueFit();});
  function resize(){
    fitViewport();queueFit();
    gesture=null;
    for(const w of win.values()){
      w.placed=false;if(!w.el.hidden)place(w,true);
    }
    dismiss();updateTasks();
  }
  window.addEventListener("resize",resize);
  document.addEventListener("dblclick",e=>{
    if(e.target.closest(".bar")&&!e.target.closest("button"))maximize(active);
  });
  document.addEventListener("pointerdown",e=>{
    if(!e.target.closest(".popup,[data-menu],#start,[data-action=clock]"))dismiss();
    const el=e.target.closest(".window");
    if(!el)return;
    const w=win.get(el.dataset.window);
    if(w!==active)raise(w);
    if(!e.target.closest("#folders,[data-action=folders]")){$("#folders").classList.remove("mobile-visible");syncPanes();}
    const handle=e.target.closest(".bar,.grip");
    if(!handle||narrow.matches||el.classList.contains("max")||e.button!==0||e.target.closest("button"))return;
    gesture={el,handle,resize:handle.classList.contains("grip"),x:e.clientX,y:e.clientY,
      l:el.offsetLeft,t:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight,ptr:e.pointerId};
    handle.setPointerCapture(e.pointerId);
  });
  document.addEventListener("pointermove",e=>{
    const g=gesture;
    if(!g||e.pointerId!==g.ptr)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(g.resize){
      g.el.style.width=clamp(g.w+dx,356,desk.clientWidth-g.l)+"px";
      g.el.style.height=clamp(g.h+dy,260,desk.clientHeight-g.t)+"px";
      syncPanes();
    }else{
      g.el.style.left=clamp(g.l+dx,0,desk.clientWidth-g.w)+"px";
      g.el.style.top=clamp(g.t+dy,0,desk.clientHeight-g.h)+"px";
    }
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"])document.addEventListener(event,()=>gesture=null);
  document.addEventListener("focusin",e=>{
    const el=e.target.closest(".window");
    if(el&&!el.hidden&&el!==active?.el)raise(win.get(el.dataset.window));
  });
  function find(){
    const q=$("#query").value.trim().toLowerCase(), c=$("#category").value;
    let count=0;
    for(const card of all("[data-case]")){
      const doc=win.get(card.dataset.case).view;
      card.hidden=!!((c&&!card.dataset.category.split(" ").includes(c))||!doc.textContent.toLowerCase().includes(q));
      if(!card.hidden)count++;
    }
    const result=count+" practice area"+(count===1?"":"s");
    $("#results").textContent=result;
    $("span",win.get("work").status).textContent=result;
    $("#empty").hidden=count>0;
  }
  $("#finder").addEventListener("input",find);
  $("#finder").addEventListener("reset",()=>requestAnimationFrame(find));
  $("#finder").addEventListener("submit",e=>{
    e.preventDefault();const matches=all("[data-case]:not([hidden])");
    if(matches.length===1)openView(matches[0].dataset.case);
  });
  function slide(n){
    clearTimeout(timer);currentSlide=n;
    all("[data-slide]").forEach((el,i)=>{
      el.hidden=i!==n;
      if(i===n && motion && el.animate && !win.get("top").el.hidden)
        el.animate([{opacity:0,transform:"translateX(8px)"},{opacity:1,transform:"none"}],{duration: 420,easing:"ease-out"});
    });
    all("[data-signal-tab]").forEach((b,i)=>b.setAttribute("aria-pressed",String(i===n)));
    if(motion&&!document.hidden)timer=setTimeout(()=>{
      if($(".lens a:focus")||$(".lens a:hover")){timer=setTimeout(()=>slide((currentSlide+1)%3),signalDelay);}
      else slide((currentSlide+1)%3);
    },signalDelay);
  }
  document.addEventListener("visibilitychange",()=>slide(currentSlide));
  function setTheme(dark){
    root.dataset.theme=dark?"dark":"luna";
    $('meta[name="theme-color"]').content=dark?"#121b46":"#165ad0";
    const name=dark?"Light mode":"Dark mode";
    for(const b of all("[data-action=theme]")){
      b.replaceChildren(icon(dark?"sun":"moon"));
      if(b.id==="phone-theme")b.setAttribute("aria-label",name);
      else b.append(document.createTextNode(name));
      b.title="Switch to "+name.toLowerCase();
    }
  }
  function setMotion(on){
    motion=on; root.dataset.motion=on?"on":"off";
    const label=on?"Pause motion":"Enable motion";
    const b=$(".dots [data-action=motion]");
    b.title=label;b.setAttribute("aria-label",label);b.textContent=on?"Ⅱ":"▶";
    $("#start-menu [data-action=motion]").replaceChildren(icon("media"),document.createTextNode(label));
    if(!on)root.classList.remove("using-mouse");
    slide(currentSlide);
  }
  const timepiece=$("#timepiece"), cal=$("#calendar");
  let monthShown, lastDay;
  function updateClock(){
    const now=new Date(), day=now.toDateString();
    const hours=now.getHours(), mins=now.getMinutes(), secs=now.getSeconds();
    $("#second").style.transform="rotate("+secs*6+"deg)";
    $("#minute").style.transform="rotate("+mins*6+"deg)";
    $("#hour").style.transform="rotate("+(hours*30+mins/2)+"deg)";
    if(day!==lastDay){
      lastDay=day;
      clock.title=now.toLocaleDateString("en-GB",{dateStyle:"full"});
      $("#weekday").textContent=now.toLocaleDateString("en-GB",{weekday:"long"});
      $("#today").textContent=now.toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
      if(!cal.hidden)calendar(monthShown);
    }
    const time=now.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
    if(clock.textContent!==time){
      $("#digital").textContent=clock.textContent=time;
      clock.setAttribute("aria-label",time+", "+clock.title);
    }
  }
  function calendar(date=new Date()){
    const month=date.getMonth(), year=date.getFullYear(), now=new Date(), days=$(".dates",cal);
    monthShown=new Date(year,month,1);
    $("strong",cal).textContent=monthShown.toLocaleString("en-GB",{month:"long",year:"numeric"});
    days.replaceChildren();
    for(const d of ["Su","Mo","Tu","We","Th","Fr","Sa"])days.append(node("b","",d));
    const first=monthShown.getDay(),last=new Date(year,month+1,0).getDate();
    for(let d=1-first;d<=last;d++){
      const today=d===now.getDate() && month===now.getMonth() && year===now.getFullYear();
      const day=node("span",today?"today":"",d>0?String(d):"");
      if(today)day.setAttribute("aria-current","date");
      days.append(day);
    }
    cal.hidden=false;
    for(const b of [clock,timepiece])b.setAttribute("aria-expanded","true");
  }

  // Local examples only. No real system counters or visitor data are collected.
  const samples={
    memory:{
      story:"memory-reliability", unit:" MB", min:80, max:180,
      prompt:"Does memory return to 100 MB?",
      fail:[100,102,101,135,142,114,115,116,149,150,128,129,127,158,168,142,140],
      pass:[100,102,101,135,142,101,100,101,137,138,101,102,100,136,142,101,100],
      issue:"40 MB above baseline after 3 cycles.", fixed:"Back to 100 MB after 3 cycles."
    },
    data:{
      story:"database-migrations", unit:" rows",min:0,max:120,
      prompt:"Did all 100 rows reach the target?",
      fail:[0,9,16,24,30,37,44,48,55,62,67,74,81,87,94,96,96],
      pass:[0,9,16,24,30,37,44,48,55,62,67,74,81,87,94,96,100],
      issue:"4 rows missing from the target.",fixed:"All 100 rows reached the target."
    },
    video:{
      story:"video-streaming", unit:" fps",min:25,max:60,
      prompt:"Does the stream hold 50 fps?",
      fail:[50,50,50,50,41,49,50,50,49,37,47,50,50,42,48,50,50],
      pass:Array(17).fill(50),
      issue:"Frame rate drops as low as 37 fps.",fixed:"Steady at 50 fps throughout."
    }
  };
  const run=$("#lab [data-action=run]"), result=$("#diagnosis"), scope=$(".scope");
  let sample, phase, tick;
  function plot(series){
    const data=series.map((n,i)=>(15*i)+","+(56-52*(n-sample.min)/(sample.max-sample.min)));
    const line="M"+data.join(" L");
    $(".trace").setAttribute("d",line);
    $(".trace-fill").setAttribute("d",line+" V60 H0 Z");
    $(".measure").textContent=series[series.length-1]+sample.unit;
  }
  function selectSample(key){
    clearTimeout(tick);
    sample=samples[key];phase="ready";
    all("[data-sample]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.sample===key)));
    $("#example").href="#"+sample.story;
    result.textContent=sample.prompt;
    scope.dataset.state=phase;
    run.disabled=false;run.lastChild.textContent="Run test";
    plot(sample.fail);
  }
  function runSample(){
    if(run.disabled)return;
    const retesting=phase==="issue", series=retesting?sample.pass:sample.fail;
    run.disabled=true;
    scope.dataset.state="running";
    result.textContent=retesting?"Checking the fix…":"Running sample test…";
    let count=0;
    function next(){
      count=motion?count+1:series.length;
      plot(series.slice(0,count));
      if(count<series.length){tick=setTimeout(next,75);return;}
      phase=retesting?"fixed":"issue";
      scope.dataset.state=phase;
      result.textContent=sample[phase];
      run.lastChild.textContent=retesting?"Run again":"Retest fix";
      run.disabled=false;
      chime();
    }
    next();
  }
  const gadgets=$("#gadgets");
  function setGadgets(show){
    gadgets.hidden=!show;
    $("#surface").classList.toggle("plain",!show);
    $("#start-menu [data-action=gadgets]").lastChild.textContent=show?"Hide widgets":"Show widgets";
    if(show)animate(gadgets,[{opacity:0,transform:"translateY(9px)"},{opacity:1,transform:"none"}]);
  }
  function desktopMenu(x,y){
    dismiss();
    menu.replaceChildren(link("top","My Portfolio"),action("search","Search QA expertise"),
      node("hr"),action("gadgets",gadgets.hidden?"Show widgets":"Hide widgets"),
      action("theme",root.dataset.theme==="dark"?"Light mode":"Dark mode"),
      action("motion",motion?"Pause motion":"Enable motion"),node("hr"),link("help","Help and Support"));
    menu.hidden=false;
    const rect=desk.getBoundingClientRect();
    menu.style.left=clamp(x,rect.left,rect.right-menu.offsetWidth)+"px";
    menu.style.top=clamp(y,rect.top,rect.bottom-menu.offsetHeight)+"px";
    menu.firstElementChild.focus({preventScroll:true});
  }
  document.addEventListener("contextmenu",e=>{
    if(!e.target.matches("body,#surface,#shortcuts,#gadgets"))return;
    e.preventDefault();
    desktopMenu(e.clientX,e.clientY);
  });
  function dismiss(){
    for(const popup of all(".popup"))popup.hidden=true;
    if(lastMenu){lastMenu.classList.remove("selected");lastMenu.setAttribute("aria-expanded","false");lastMenu=null;}
    $("#start").setAttribute("aria-expanded","false");clock.setAttribute("aria-expanded","false");
    timepiece.setAttribute("aria-expanded","false");
  }
  function showMenu(b){
    const rect=b.getBoundingClientRect();
    const options={
      File:[link("profile"),action("print","Print résumé…"),link("contact"),action("close","Close")],
      Edit:[action("copy","Copy email address"),action("search","Find a skill…")],
      View:[action("icons","Large icons"),action("list","List"),action("folders","Toggle folders"),action("show","Show Desktop")],
      Views:[action("icons","Large icons"),action("list","List")],
      Favorites:[link("automation-scripting"),link("crash-diagnostics"),link("database-migrations"),link("profile")],
      Tools:[link("toolkit"),action("theme",root.dataset.theme==="dark"?"Light mode":"Dark mode"),action("motion",motion?"Pause motion":"Enable motion")],
      Help:[link("help"),link("about")]
    };
    menu.replaceChildren(...options[b.dataset.menu]);menu.hidden=false;
    menu.style.top=clamp(rect.bottom,0,desk.clientHeight-menu.offsetHeight)+"px";
    menu.style.left=clamp(rect.left,0,innerWidth-menu.offsetWidth)+"px";
    lastMenu=b;b.classList.add("selected");b.setAttribute("aria-expanded","true");
    menu.firstElementChild.focus({preventScroll:true});
  }
  async function copyEmail(){
    const mail=$("#email");
    try{await navigator.clipboard.writeText(mail.textContent);notice("Email address copied.");}
    catch{
      openView("contact");
      const range=document.createRange();range.selectNodeContents(mail);
      const selection=getSelection(); selection.removeAllRanges();selection.addRange(range);
      notice("Email selected. Use Copy on your device.");
    }
  }
  function doAction(id,btn){
    if(id==="previous"||id==="next"||id==="today"){
      calendar(id==="today"?new Date():new Date(monthShown.getFullYear(),monthShown.getMonth()+(id==="next"?1:-1),1));
      return;
    }
    const startOpen=!startMenu.hidden,calOpen=!cal.hidden;
    dismiss();
    switch(id){
      case "start":
        if(!startOpen){
          startMenu.hidden=false;$("#start").setAttribute("aria-expanded","true");
          animate(startMenu,[{opacity:.6,transform:"translateY(12px)"},{opacity:1,transform:"none"}]);
          $("a",startMenu).focus({preventScroll:true});
        }
        break;
      case "clock":
        if(!calOpen){calendar();$("[data-action=today]",cal).focus({preventScroll:true});}
        break;
      case "gadgets":setGadgets(gadgets.hidden);store("gadgets",gadgets.hidden?"off":"on");break;
      case "run":runSample();break;
      case "sound":
        sound=!sound;chime();btn.setAttribute("aria-pressed",String(sound));
        btn.title=sound?"Turn sound off":"Turn sound on";btn.setAttribute("aria-label",btn.title);
        notice("Window sounds "+(sound?"on":"off"));break;
      case "theme":setTheme(root.dataset.theme!=="dark");store("desktop-theme",root.dataset.theme);break;
      case "motion":setMotion(!motion);store("motion",root.dataset.motion);break;
      case "folders":toggleFolders();break;
      case "list":case "icons":$(".home").classList.toggle("list-view",id==="list");break;
      case "show":desktop();break;
      case "close":hide(active,true);break;
      case "recover":openView(btn.dataset.restore);break;
      case "min":hide(active);break;
      case "max":maximize(active);break;
      case "back":if(index>0)openView(historyList[--index],false);break;
      case "forward":if(index+1<historyList.length)openView(historyList[++index],false);break;
      case "go":openView($("#path").value);$("#path").value="top";break;
      case "search":openView("work");$("#query").focus();$("#query").select();break;
      case "copy":copyEmail();break;
      case "print":openView("profile");window.print();break;
    }
  }
  document.addEventListener("click",e=>{
    const b=e.target.closest("a,button");
    if(!b)return;
    if(b.dataset.sample){dismiss();selectSample(b.dataset.sample);}
    else if(b.dataset.task){
      dismiss();
      const w=win.get(b.dataset.task);
      if(active===w)hide(w);else openView(w.id);
    } else if(b.dataset.menu){
      const already=lastMenu===b;dismiss();if(!already)showMenu(b);
    } else if(b.dataset.action)doAction(b.dataset.action,b);
    else if(b.dataset.signalTab)slide(all("[data-signal-tab]").indexOf(b));
    else if(b.matches("a")){
      dismiss();
      if(b.getAttribute("href").startsWith("#")&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
        const id=b.hash.slice(1);if(!win.has(id))return;
        e.preventDefault();openView(id);
      }
    }
  });
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"){
      if(!menu.hidden){const b=lastMenu;dismiss();b?.focus();}
      else if(!startMenu.hidden){dismiss();$("#start").focus();}
      else if(!$("#calendar").hidden)dismiss();
      else if(e.target===$("#query")&&$("#query").value)return;
      else if(active)hide(active,true);
    }
    if(e.altKey&&e.key==="F3"){e.preventDefault();doAction("search");}
    const list=e.target.closest("#menu,#start-menu");
    if(list&&["ArrowDown","ArrowUp"].includes(e.key)){
      const nodes=all("a,button",list), d=e.key==="ArrowDown"?1:-1;
      e.preventDefault();nodes[(nodes.indexOf(e.target)+nodes.length+d)%nodes.length].focus();
    }
  });
  document.addEventListener("pointerdown",e=>{
    if(e.target.closest("select"))root.classList.remove("using-mouse");
  });
  function route(){
    const raw=location.hash.slice(1)||document.body.dataset.initial;
    const id=({skills:"toolkit",process:"approach",experience:"about",main:"top"})[raw]||raw;
    if(id==="desktop"||(!win.has(id)&&document.body.dataset.initial==="desktop")){
      if(active)desktop();else updateTasks();
      return;
    }
    openView(win.has(id)?id:document.body.dataset.initial,true,false);
  }
  window.addEventListener("hashchange",route);
  // Match the pointer tip precisely. The trail is transient and suppressed on touch and drag.
  const pointer=$("#pointer");
  let stamp=0;
  document.addEventListener("pointermove",e=>{
    if(!motion||e.pointerType!=="mouse"){
      root.classList.remove("using-mouse");return;
    }
    const x=e.clientX,y=e.clientY;
    pointer.style.transform="translate3d("+x+"px,"+y+"px,0)";
    pointer.classList.toggle("over",!!e.target.closest("button,a,select,summary"));
    root.classList.add("using-mouse");
    if(!gesture && e.timeStamp-stamp>18 && pointer.animate){
      const dot=node("i","trail");document.body.append(dot);stamp=e.timeStamp;
      dot.style.left=x+"px";dot.style.top=y+"px";
      const anim=dot.animate([{opacity:.95,transform:"scale(1)"},{opacity:0,transform:"scale(.15)"}],190);
      anim.onfinish=anim.oncancel=()=>dot.remove();
    }
  });
  root.addEventListener("pointerleave",()=>root.classList.remove("using-mouse"));
  window.addEventListener("blur",()=>{root.classList.remove("using-mouse");gesture=null;});
  document.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="mouse")root.classList.remove("using-mouse");
    else animate($("#pointer svg"),[{transform:"scale(.78)"},{transform:"scale(1.22)"},{transform:"scale(1)"}]);
  });
  setTheme(read("desktop-theme")!=="luna");
  selectSample("memory");
  $("[data-action=sound]").setAttribute("aria-pressed","false");
  root.classList.add("xp");
  fitViewport();queueFit();
  updateClock();setInterval(()=>{if(!document.hidden)updateClock();},1000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)updateClock();});
  route();booting=false;setMotion(motion);
  setGadgets(read("gadgets")!=="off");
})();
