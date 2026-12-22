/* Quotex OTC AI floating panel — loaded by bookmarklet on Quotex web */
(function(){
if(document.getElementById('qxai-panel')){document.getElementById('qxai-panel').style.display='block';return;}

"use strict";
/* ---------- Indicator math (pure, testable) ---------- */
function emaSeries(values, period){
  const k=2/(period+1), out=[]; let prev=null;
  for(const v of values){ prev = prev===null ? v : v*k + prev*(1-k); out.push(prev); }
  return out;
}
function rsiValue(closes, period){
  period=period||14; if(closes.length<period+1) return null;
  let gain=0, loss=0;
  for(let i=closes.length-period;i<closes.length;i++){ const d=closes[i]-closes[i-1]; if(d>0)gain+=d; else loss-=d; }
  if(loss===0) return 100; const rs=(gain/period)/(loss/period); return 100-100/(1+rs);
}
function macdHist(closes){
  if(closes.length<35) return null;
  const fast=emaSeries(closes,12), slow=emaSeries(closes,26);
  const line=closes.map((_,i)=>fast[i]-slow[i]);
  const sig=emaSeries(line,9);
  return line[line.length-1]-sig[sig.length-1];
}
function bollinger(closes, period, mult){
  period=period||20; mult=mult||2; if(closes.length<period) return null;
  const slice=closes.slice(-period), mean=slice.reduce((a,b)=>a+b,0)/period;
  const sd=Math.sqrt(slice.reduce((a,b)=>a+(b-mean)*(b-mean),0)/period);
  return {upper:mean+mult*sd, mid:mean, lower:mean-mult*sd};
}
function detectPattern(c){
  if(c.length<3) return {name:"—",dir:0};
  const a=c[c.length-3], b=c[c.length-2], d=c[c.length-1];
  const body=x=>Math.abs(x.close-x.open), range=x=>Math.max(x.high-x.low,1e-12);
  const green=x=>x.close>x.open, red=x=>x.close<x.open;
  if(green(d)&&red(b)&&d.close>=b.open&&d.open<=b.close&&body(d)>body(b)) return {name:"Bullish Engulfing",dir:1};
  if(red(d)&&green(b)&&d.close<=b.open&&d.open>=b.close&&body(d)>body(b)) return {name:"Bearish Engulfing",dir:-1};
  if(red(a)&&body(b)<range(b)*0.3&&green(d)&&d.close>(a.open+a.close)/2) return {name:"Morning Star",dir:1};
  if(green(a)&&body(b)<range(b)*0.3&&red(d)&&d.close<(a.open+a.close)/2) return {name:"Evening Star",dir:-1};
  const lowerWick=Math.min(d.open,d.close)-d.low, upperWick=d.high-Math.max(d.open,d.close);
  if(lowerWick>body(d)*2&&upperWick<body(d)) return {name:"Hammer",dir:1};
  if(upperWick>body(d)*2&&lowerWick<body(d)) return {name:"Shooting Star",dir:-1};
  if(body(d)<range(d)*0.1) return {name:"Doji (অনিশ্চিত)",dir:0};
  if(body(d)>range(d)*0.85) return {name:green(d)?"Bullish Marubozu":"Bearish Marubozu",dir:green(d)?1:-1};
  return {name:"স্পষ্ট প্যাটার্ন নেই",dir:0};
}
function analyze(candles){
  // candles: oldest -> newest, closed candles only
  const closes=candles.map(c=>c.close), last=candles[candles.length-1];
  const e9=emaSeries(closes,9), e21=emaSeries(closes,21), e50=emaSeries(closes,50);
  const rsi=rsiValue(closes), macd=macdHist(closes), bb=bollinger(closes), pat=detectPattern(candles);
  const recent=candles.slice(-10);
  const slope=recent.length>1 ? (recent[recent.length-1].close-recent[0].close)/recent[0].close : 0;
  const support=Math.min.apply(null,candles.slice(-30).map(c=>c.low));
  const resistance=Math.max.apply(null,candles.slice(-30).map(c=>c.high));
  let bull=0, bear=0; const reasons=[];
  if(e9[e9.length-1]>e21[e21.length-1]){bull+=18;reasons.push("EMA 9, EMA 21-এর উপরে — স্বল্পমেয়াদি trend উপরে।");}
  else{bear+=18;reasons.push("EMA 9, EMA 21-এর নিচে — স্বল্পমেয়াদি trend নিচে।");}
  if(last.close>e50[e50.length-1]){bull+=10;reasons.push("দাম EMA 50-এর উপরে।");}
  else{bear+=10;reasons.push("দাম EMA 50-এর নিচে।");}
  if(rsi!==null){
    if(rsi>=55&&rsi<=70){bull+=14;reasons.push("RSI "+rsi.toFixed(0)+" — ক্রেতাদের শক্তি আছে, অতিরিক্ত গরম নয়।");}
    else if(rsi>=30&&rsi<=45){bear+=14;reasons.push("RSI "+rsi.toFixed(0)+" — বিক্রেতাদের শক্তি আছে।");}
    else if(rsi>75){bear+=4;reasons.push("RSI "+rsi.toFixed(0)+" — overbought, উপরে গেলে সতর্কতা।");}
    else if(rsi<25){bull+=4;reasons.push("RSI "+rsi.toFixed(0)+" — oversold, নিচে গেলে সতর্কতা।");}
    else reasons.push("RSI "+rsi.toFixed(0)+" — মাঝামাঝি, স্পষ্ট দিক নেই।");
  }
  if(macd!==null){
    if(Math.abs(macd)/last.close<0.00002){reasons.push("MACD histogram প্রায় শূন্য — momentum স্পষ্ট নয়।");}
    else if(macd>0){bull+=16;reasons.push("MACD histogram positive — momentum উপরে।");}
    else{bear+=16;reasons.push("MACD histogram negative — momentum নিচে।");}
  }
  if(bb){
    const pos=(last.close-bb.lower)/Math.max(bb.upper-bb.lower,1e-12);
    if(pos>0.55&&pos<0.9){bull+=10;reasons.push("দাম Bollinger-এর উপরের অর্ধেকে।");}
    else if(pos<0.45&&pos>0.1){bear+=10;reasons.push("দাম Bollinger-এর নিচের অর্ধেকে।");}
    else if(pos>=0.9){bear+=3;reasons.push("দাম Bollinger upper band ছুঁয়েছে — ফিরে আসার ঝুঁকি।");}
    else if(pos<=0.1){bull+=3;reasons.push("দাম Bollinger lower band ছুঁয়েছে — ফিরে আসার সম্ভাবনা।");}
  }
  if(slope>0.0004){bull+=12;reasons.push("শেষ ১০ ক্যান্ডেলে দাম উপরের দিকে গেছে।");}
  else if(slope<-0.0004){bear+=12;reasons.push("শেষ ১০ ক্যান্ডেলে দাম নিচের দিকে গেছে।");}
  else reasons.push("শেষ ১০ ক্যান্ডেল প্রায় sideways — trend দুর্বল।");
  if(pat.dir>0){bull+=14;reasons.push("Pattern: "+pat.name+" (bullish)।");}
  else if(pat.dir<0){bear+=14;reasons.push("Pattern: "+pat.name+" (bearish)।");}
  else reasons.push("Pattern: "+pat.name+"।");
  const range30=Math.max(resistance-support,1e-12);
  if((resistance-last.close)/range30<0.08){bear+=4;reasons.push("দাম resistance-এর খুব কাছে — CALL ঝুঁকিপূর্ণ।");}
  if((last.close-support)/range30<0.08){bull+=4;reasons.push("দাম support-এর খুব কাছে — PUT ঝুঁকিপূর্ণ।");}
  const total=bull+bear, win=Math.max(bull,bear);
  let confidence=total?Math.round(win/total*100):0;
  confidence=Math.min(confidence,92);
  const sideways=Math.abs(slope)<=0.0004 && Math.abs(e9[e9.length-1]-e21[e21.length-1])/last.close<0.0003;
  const dir=bull>bear?1:-1;
  const trend15=closes.length>16?(last.close-closes[closes.length-16])/closes[closes.length-16]:0;
  const trend30=closes.length>31?(last.close-closes[closes.length-31])/closes[closes.length-31]:0;
  const m5Conflict=(dir>0&&(trend15<-0.0002||trend30<0))||(dir<0&&(trend15>0.0002||trend30>0));
  let conflicts=0;
  if((e9[e9.length-1]>e21[e21.length-1]?1:-1)!==dir)conflicts++;
  if(macd!==null&&Math.abs(macd)/last.close>=0.00002&&(macd>0?1:-1)!==dir)conflicts++;
  if(Math.abs(slope)>0.0004&&(slope>0?1:-1)!==dir)conflicts++;
  if(m5Conflict)conflicts++;
  let signal="WAIT";
  if(sideways) confidence=Math.min(confidence,65);
  if(conflicts>=2) confidence=Math.min(confidence,68);
  if(!sideways && conflicts<2 && confidence>=80) signal=dir>0?"CALL":"PUT";
  if(sideways) reasons.push("Sideways market — নিয়ম অনুযায়ী WAIT।");
  if(m5Conflict) reasons.push("বড় trend (M5) সিগন্যালের উল্টো দিকে — WAIT।");
  if(conflicts>=2) reasons.push("Indicator-গুলো একমত নয় — WAIT।");
  if(signal==="WAIT"&&confidence<80) reasons.push("Confidence 80-এর নিচে — দুর্বল সিগন্যাল, ট্রেড নয়।");
  return {signal,confidence,bull,bear,reasons,rsi,macd,bb,pattern:pat.name,slope,
    ema9:e9[e9.length-1],ema21:e21[e21.length-1],ema50:e50[e50.length-1],support,resistance};
}


function fullPatterns(c){
  var out=[],n=c.length; if(n<5)return out;
  var g=function(x){return x.close>x.open;},r=function(x){return x.close<x.open;};
  var body=function(x){return Math.abs(x.close-x.open);};
  var range=function(x){return Math.max(x.high-x.low,1e-12);};
  var a=c[n-3],b=c[n-2],d=c[n-1];
  if(g(d)&&r(b)&&d.close>=b.open&&d.open<=b.close&&body(d)>body(b))out.push('Bullish Engulfing ▲');
  if(r(d)&&g(b)&&d.close<=b.open&&d.open>=b.close&&body(d)>body(b))out.push('Bearish Engulfing ▼');
  if(r(a)&&body(b)<range(b)*0.3&&g(d)&&d.close>(a.open+a.close)/2)out.push('Morning Star ▲');
  if(g(a)&&body(b)<range(b)*0.3&&r(d)&&d.close<(a.open+a.close)/2)out.push('Evening Star ▼');
  var lw=Math.min(d.open,d.close)-d.low,uw=d.high-Math.max(d.open,d.close);
  if(lw>body(d)*2&&uw<body(d))out.push('Hammer / Pin Bar ▲');
  if(uw>body(d)*2&&lw<body(d))out.push('Shooting Star / Pin Bar ▼');
  if(body(d)<range(d)*0.1)out.push('Doji — অনিশ্চিত');
  if(body(d)>range(d)*0.85)out.push(g(d)?'Bullish Marubozu ▲':'Bearish Marubozu ▼');
  if(g(a)&&g(b)&&g(d)&&b.close>a.close&&d.close>b.close)out.push('Three White Soldiers ▲');
  if(r(a)&&r(b)&&r(d)&&b.close<a.close&&d.close<b.close)out.push('Three Black Crows ▼');
  if(Math.abs(b.low-d.low)<range(d)*0.05&&g(d))out.push('Tweezer Bottom ▲');
  if(Math.abs(b.high-d.high)<range(d)*0.05&&r(d))out.push('Tweezer Top ▼');
  if(d.high<b.high&&d.low>b.low)out.push('Inside Bar — ব্রেকআউটের অপেক্ষা');
  if(d.high>b.high&&d.low<b.low)out.push('Outside Bar — শক্তিশালী মুভ');
  var up=0,dn=0;for(var i=n-5;i<n;i++){if(g(c[i]))up++;else if(r(c[i]))dn++;}
  out.push('শেষ ৫ ক্যান্ডেল: '+up+' সবুজ / '+dn+' লাল');
  var hi=Math.max.apply(null,c.slice(-30).map(function(x){return x.high;}));
  var lo=Math.min.apply(null,c.slice(-30).map(function(x){return x.low;}));
  var pos=(d.close-lo)/Math.max(hi-lo,1e-12);
  out.push(pos>0.85?'Resistance-এর কাছে ⚠️':pos<0.15?'Support-এর কাছে ⚠️':'Support/Resistance-এর মাঝখানে');
  if(!out.length)out.push('স্পষ্ট প্যাটার্ন নেই');
  return out;
}


function allCandleScan(c){
  var out=[],w=c.slice(-60),n=w.length;
  var g=function(x){return x.close>x.open;},r=function(x){return x.close<x.open;};
  var body=function(x){return Math.abs(x.close-x.open);};
  var range=function(x){return Math.max(x.high-x.low,1e-12);};
  var cnt={engB:0,engS:0,hammer:0,star:0,doji:0,maruB:0,maruS:0,green:0,red:0};
  var streak=0,maxG=0,maxR=0,cur=0,dir=0;
  for(var i=0;i<n;i++){var d=w[i],b=w[i-1];
    if(g(d))cnt.green++;else if(r(d))cnt.red++;
    if(b&&g(d)&&r(b)&&d.close>=b.open&&d.open<=b.close)cnt.engB++;
    if(b&&r(d)&&g(b)&&d.close<=b.open&&d.open>=b.close)cnt.engS++;
    var lw=Math.min(d.open,d.close)-d.low,uw=d.high-Math.max(d.open,d.close);
    if(lw>body(d)*2&&uw<body(d))cnt.hammer++;
    if(uw>body(d)*2&&lw<body(d))cnt.star++;
    if(body(d)<range(d)*0.1)cnt.doji++;
    if(body(d)>range(d)*0.85){if(g(d))cnt.maruB++;else cnt.maruS++;}
    var dd=g(d)?1:(r(d)?-1:0);
    if(dd===dir&&dd!==0)cur++;else{dir=dd;cur=dd?1:0;}
    if(dir>0)maxG=Math.max(maxG,cur);if(dir<0)maxR=Math.max(maxR,cur);
  }
  out.push('সব '+n+' ক্যান্ডেল: '+cnt.green+' সবুজ / '+cnt.red+' লাল');
  out.push('Engulfing ▲'+cnt.engB+' ▼'+cnt.engS+' · Hammer '+cnt.hammer+' · Shooting Star '+cnt.star+' · Doji '+cnt.doji);
  out.push('Marubozu ▲'+cnt.maruB+' ▼'+cnt.maruS+' · সবচেয়ে লম্বা ধারা: সবুজ '+maxG+' / লাল '+maxR);
  var first=w[0].close,last=w[n-1].close,mid=w[Math.floor(n/2)].close;
  out.push(last>mid&&mid>first?'গঠন: Higher High + Higher Low (আপট্রেন্ড) ▲':
           last<mid&&mid<first?'গঠন: Lower High + Lower Low (ডাউনট্রেন্ড) ▼':'গঠন: সাইডওয়ে / রেঞ্জ');
  var bodies=w.map(body),avg=bodies.reduce(function(x,y){return x+y;},0)/n;
  out.push(body(w[n-1])>avg*1.5?'শেষ ক্যান্ডেল: বড় বডি — শক্তিশালী মোমেন্টাম':
           body(w[n-1])<avg*0.5?'শেষ ক্যান্ডেল: ছোট বডি — দুর্বল/অনিশ্চিত':'শেষ ক্যান্ডেল: স্বাভাবিক বডি');
  return out;
}

var PAIRS=["EURUSD_otc","GBPUSD_otc","USDJPY_otc","AUDUSD_otc","USDCAD_otc","USDCHF_otc","EURGBP_otc","EURJPY_otc","GBPJPY_otc","XAUUSD_otc","BTCUSD_otc","USDINR_otc","USDBDT_otc","USDPKR_otc","BRLUSD_otc","USDNGN_otc"];
var candles=[],lastA=null,aiAuto=false,lastAiEpoch=0,aiBusy=false;
var d=document.createElement('div');d.id='qxai-panel';
d.style.cssText='position:fixed;top:70px;right:8px;width:215px;z-index:2147483647;background:rgba(11,18,32,.96);color:#e8eef7;border:1px solid #2b3d5f;border-radius:14px;padding:8px;font-family:system-ui,sans-serif;font-size:12px;box-shadow:0 8px 30px rgba(0,0,0,.6)';
d.innerHTML='<div id="qxai-head" style="display:flex;justify-content:space-between;align-items:center;cursor:move;font-weight:800">'
+'<span>🤖 OTC AI Panel</span><span><button id="qxai-min" style="background:#1e2c47;color:#fff;border:0;border-radius:6px;padding:2px 8px">–</button> '
+'<button id="qxai-x" style="background:#7f1d1d;color:#fff;border:0;border-radius:6px;padding:2px 8px">✕</button></span></div>'
+'<div id="qxai-body">'
+'<select id="qxai-pair" style="width:100%;margin:8px 0;background:#0b1220;color:#e8eef7;border:1px solid #2b3d5f;border-radius:8px;padding:8px">'
+PAIRS.map(function(p){return '<option value="'+p+'">'+p.replace('_otc',' (OTC)')+'</option>';}).join('')+'</select>'
+'<div id="qxai-sig" style="text-align:center;border-radius:10px;padding:10px;background:#713f12"><div style="font-size:30px;font-weight:900" id="qxai-big">WAIT</div>'
+'<div id="qxai-conf">Confidence —</div><div id="qxai-price" style="font-size:11px;opacity:.85"></div>'
+'<div id="qxai-time" style="font-size:13px;font-weight:800;margin-top:4px">🕐 সিগন্যালের সময়: —</div>'
+'<div id="qxai-entry" style="font-size:13px;font-weight:800">⏰ Entry: —</div>'
+'<div id="qxai-session" style="font-size:11px;margin-top:2px"></div></div>'
+'<div id="qxai-why" style="display:none;font-size:11px;line-height:1.5;margin:6px 0;color:#c7d4ea"></div>'
+'<button id="qxai-ai" style="width:100%;background:#1d4ed8;color:#fff;border:0;border-radius:8px;padding:9px;font-weight:700;margin-top:6px">🤖 AI দিয়ে বিশ্লেষণ</button>'
+'<div style="display:flex;gap:6px;margin-top:6px"><button id="qxai-auto" style="flex:1;background:#1e2c47;color:#fff;border:0;border-radius:8px;padding:7px">Auto AI: বন্ধ</button>'
+'<button id="qxai-keys" style="flex:1;background:#1e2c47;color:#fff;border:0;border-radius:8px;padding:7px">⚙️ Key</button></div>'
+'<div style="display:flex;gap:6px;margin-top:6px"><button id="qxai-detail" style="flex:1;background:#1e2c47;color:#fff;border:0;border-radius:8px;padding:7px">বিস্তারিত দেখুন</button>'
+'<button id="qxai-sound" style="flex:1;background:#1e2c47;color:#fff;border:0;border-radius:8px;padding:7px">🔊 সাউন্ড: চালু</button></div>'
+'<button id="qxai-minute" style="width:100%;background:#14532d;color:#fff;border:0;border-radius:8px;padding:8px;font-weight:700;margin-top:6px">⏱️ প্রতি মিনিটে সিগন্যাল: চালু</button>'
+'<div id="qxai-out" style="font-size:12px;line-height:1.55;margin-top:8px"></div>'
+'</div>';
document.body.appendChild(d);
var $=function(id){return document.getElementById(id);};
function fmtTime(dt){return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(dt);}
function signalTimeText(){return '🕐 সিগন্যালের সময়: '+fmtTime(new Date())+' (ঢাকা)';}
var lastAlertAt=0;
function alertStrong(){
  if(localStorage.getItem('qxai_sound')==='0')return;
  var now=Date.now(); if(now-lastAlertAt<55000)return; lastAlertAt=now;
  try{if(navigator.vibrate)navigator.vibrate([200,100,200]);}catch(e){}
  try{
    var AC=window.AudioContext||window.webkitAudioContext; if(!AC)return;
    var ctx=alertStrong.ctx||(alertStrong.ctx=new AC());
    if(ctx.state==='suspended')ctx.resume();
    [880,880,1320].forEach(function(f,i){
      var o=ctx.createOscillator(),g=ctx.createGain();
      o.type='sine';o.frequency.value=f;
      g.gain.setValueAtTime(0.25,ctx.currentTime+i*0.22);
      g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+i*0.22+0.2);
      o.connect(g);g.connect(ctx.destination);
      o.start(ctx.currentTime+i*0.22);o.stop(ctx.currentTime+i*0.22+0.21);
    });
  }catch(e){}
}
$('qxai-x').onclick=function(){d.remove();};
$('qxai-min').onclick=function(){var b=$('qxai-body');b.style.display=b.style.display==='none'?'block':'none';};
var drag=null;
$('qxai-head').addEventListener('touchstart',function(e){var t=e.touches[0];drag={x:t.clientX-d.offsetLeft,y:t.clientY-d.offsetTop};},{passive:true});
document.addEventListener('touchmove',function(e){if(!drag)return;var t=e.touches[0];d.style.left=Math.max(0,t.clientX-drag.x)+'px';d.style.top=Math.max(0,t.clientY-drag.y)+'px';d.style.right='auto';},{passive:true});
document.addEventListener('touchend',function(){drag=null;});
function askKeys(){
  var b=prompt('Bangladeshi Trader API key বসান (API-...):',localStorage.getItem('qxai_bdt')||'');
  if(b)localStorage.setItem('qxai_bdt',b.replace(/\s+/g,''));
  var g=prompt('Groq AI key বসান (gsk_...):',localStorage.getItem('qxai_groq')||'');
  if(g)localStorage.setItem('qxai_groq',g.replace(/\s+/g,''));
  load();
}
$('qxai-keys').onclick=askKeys;
function closed(){var n=Math.floor(Date.now()/1000);return candles.filter(function(c){return c.epoch<=n-60;});}
async function load(){
  var key=localStorage.getItem('qxai_bdt');
  if(!key){$('qxai-why').textContent='⚙️ Key বাটনে চাপ দিয়ে দুটো key বসান।';return;}
  try{
    var url='https://bangladeshitrader.com/chart/Qx.php?timeframe=M1&pair='+$('qxai-pair').value+'&count=120&key='+encodeURIComponent(key);
    var r=await fetch(url),j=await r.json();
    if(!j.success)throw new Error((j.code||'')+' '+(j.error||'ডেটা আসেনি'));
    candles=j.data.slice().reverse().map(function(c){return{epoch:c.epoch,open:+c.open,high:+c.high,low:+c.low,close:+c.close};});
    var c=closed(); if(c.length<55){$('qxai-why').textContent='ক্যান্ডেল কম ('+c.length+'/55)';return;}
    var a=analyze(c);lastA=a;
    $('qxai-big').textContent=a.signal;
    $('qxai-conf').textContent='Confidence '+a.confidence+'/100';
    $('qxai-sig').style.background=a.signal==='CALL'?'#14532d':a.signal==='PUT'?'#7f1d1d':'#713f12';
    $('qxai-price').textContent=$('qxai-pair').value.replace('_otc','')+' · '+c[c.length-1].close.toFixed(5)+' · RSI '+(a.rsi?a.rsi.toFixed(0):'—');
    $('qxai-time').textContent=signalTimeText();tickEntry();
    if(a.signal!=='WAIT'&&a.confidence>=80)alertStrong();
    $('qxai-why').innerHTML='<b>প্যাটার্ন:</b><br>'+fullPatterns(c).concat(allCandleScan(c)).map(function(x){return '• '+x;}).join('<br>')
    +'<br><b>কারণ:</b><br>'+a.reasons.slice(0,3).map(function(x){return '• '+x;}).join('<br>');
    if(aiAuto&&c[c.length-1].epoch!==lastAiEpoch){lastAiEpoch=c[c.length-1].epoch;askAI();}
  }catch(e){$('qxai-why').textContent='ডেটা আসছে না: '+e.message;}
}
async function askAI(){
  var key=localStorage.getItem('qxai_groq'),out=$('qxai-out'),c=closed();
  if(!key){out.textContent='⚙️ Key বাটনে Groq key (gsk_...) বসান।';return;}
  if(c.length<30)return;aiBusy=true;
  var a=lastA||analyze(c);
  out.innerHTML='⚡ সিদ্ধান্ত: <b>'+a.signal+' '+a.confidence+'</b><br>'+signalTimeText()+'<br>AI যাচাই করছে…';
  var rows=c.slice(-60).map(function(x){return[x.open,x.high,x.low,x.close].map(function(v){return+v.toFixed(5);}).join(',');}).join('\n');
  var prompt='You are a careful technical analyst for 1-minute OTC binary options (Quotex). Pair: '+$('qxai-pair').value+
   '. Last 60 one-minute candles (open,high,low,close), oldest first:\n'+rows+
   '\nRSI='+(a.rsi?a.rsi.toFixed(1):'n/a')+', EMA9='+a.ema9.toFixed(5)+', EMA21='+a.ema21.toFixed(5)+', EMA50='+a.ema50.toFixed(5)+
   ', MACD hist='+(a.macd===null?'n/a':a.macd.toFixed(6))+', patterns=['+fullPatterns(c).concat(allCandleScan(c)).join('; ')+'], pattern='+a.pattern+', rule-based='+a.signal+' '+a.confidence+
   '. Predict NEXT 1-minute candle. Be conservative: WAIT unless clearly strong (80+). Reply ONLY JSON: {"signal":"CALL|PUT|WAIT","confidence":0-100,"reasons":["short Bengali","short Bengali"],"risk":"short Bengali"}';
  var models=['openai/gpt-oss-20b','qwen/qwen3.8-27b','openai/gpt-oss-120b'],err='';
  for(var i=0;i<models.length;i++){
    try{
      var r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},
        body:JSON.stringify({model:models[i],temperature:0.2,max_tokens:220,reasoning_effort:'low',response_format:{type:'json_object'},messages:[{role:'user',content:prompt}]})});
      var j=await r.json().catch(function(){return null;});
      if(!r.ok||!j){err=(j&&j.error&&(j.error.message||j.error))||('HTTP '+r.status);continue;}
      var o=JSON.parse(j.choices[0].message.content);
      var sig=['CALL','PUT','WAIT'].indexOf(o.signal)>=0?o.signal:'WAIT';
      var conf=Math.max(0,Math.min(100,Math.round(+o.confidence||0)));
      var verdict=(sig===a.signal&&sig!=='WAIT'&&conf>=80&&a.confidence>=80)?'✅ দুটো মত মিলেছে — শক্তিশালী '+sig
        :(sig==='WAIT'||a.signal==='WAIT'?'⏳ একদিকে WAIT — ট্রেড নয়':'⚠️ মত মেলেনি — ট্রেড নয়');
      if(sig===a.signal&&sig!=='WAIT'&&conf>=80&&a.confidence>=80){lastAlertAt=0;alertStrong();}
      out.innerHTML='<b style="font-size:18px">AI: '+sig+' '+conf+'</b><br>'+signalTimeText()+'<br>'+verdict+'<br>'
        +(o.reasons||[]).map(function(x){return '• '+String(x).replace(/</g,'&lt;');}).join('<br>')
        +(o.risk?'<br><span style="color:#fbbf24">ঝুঁকি: '+String(o.risk).replace(/</g,'&lt;')+'</span>':'');
      aiBusy=false;return;
    }catch(e){err=e.message;}
  }
  aiBusy=false;out.textContent='AI হয়নি: '+err;
}
$('qxai-ai').onclick=async function(){await load();askAI();};
$('qxai-sig').style.cursor='pointer';
$('qxai-sig').title='টাচ করলেই নতুন সিগন্যাল';
$('qxai-sig').onclick=async function(){await load();askAI();};
$('qxai-auto').onclick=function(){aiAuto=!aiAuto;$('qxai-auto').textContent='Auto AI: '+(aiAuto?'চালু':'বন্ধ');if(aiAuto)askAI();};
$('qxai-detail').onclick=function(){var w=$('qxai-why'),open=w.style.display!=='none';w.style.display=open?'none':'block';$('qxai-detail').textContent=open?'বিস্তারিত দেখুন':'বিস্তারিত লুকান';};
function soundLabel(){$('qxai-sound').textContent=localStorage.getItem('qxai_sound')==='0'?'🔇 সাউন্ড: বন্ধ':'🔊 সাউন্ড: চালু';}
$('qxai-sound').onclick=function(){var off=localStorage.getItem('qxai_sound')==='0';localStorage.setItem('qxai_sound',off?'1':'0');soundLabel();if(off){lastAlertAt=0;alertStrong();}};
soundLabel();
function minuteLabel(){var on=localStorage.getItem('qxai_minute')!=='0';$('qxai-minute').textContent=on?'⏱️ প্রতি মিনিটে সিগন্যাল: চালু':'⏱️ প্রতি মিনিটে সিগন্যাল: বন্ধ';$('qxai-minute').style.background=on?'#14532d':'#1e2c47';}
$('qxai-minute').onclick=function(){var on=localStorage.getItem('qxai_minute')!=='0';localStorage.setItem('qxai_minute',on?'0':'1');minuteLabel();if(!on){load().then(function(){if(localStorage.getItem('qxai_groq'))askAI();});}};
minuteLabel();
var lastMinuteSignal='';
setInterval(function(){
  if(localStorage.getItem('qxai_minute')==='0')return;
  var now=new Date();
  if(now.getSeconds()<5)return;
  var key=now.getFullYear()+'-'+now.getMonth()+'-'+now.getDate()+' '+now.getHours()+':'+now.getMinutes();
  if(key===lastMinuteSignal)return;
  lastMinuteSignal=key;
  load().then(function(){if(localStorage.getItem('qxai_groq'))askAI();});
},500);
$('qxai-pair').onchange=load;
if(!localStorage.getItem('qxai_bdt')||!localStorage.getItem('qxai_groq'))askKeys();else load();
setInterval(load,10000);
function tickEntry(){
  var now=new Date(),sec=60-now.getSeconds();
  var next=new Date(now.getTime()+sec*1000);
  var expiry=new Date(next.getTime()+60000);
  var el=$('qxai-entry'); if(el)el.textContent='⏰ Entry: '+fmtTime(next)+' (আর '+sec+' সে.) · Expiry: '+fmtTime(expiry)+' (1 মিনিট)';
  var dh=+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',hour:'2-digit',hour12:false}).format(now);
  var ses=dh>=18&&dh<23?'🟢 সেরা সময় (London+NY) — ট্রেড নেওয়া যায়':
          dh>=13&&dh<18?'🟢 ভালো সময় (London) — ট্রেড নেওয়া যায়':
          dh>=23||dh<2?'🟡 মোটামুটি (NY) — সাবধানে':
          dh>=7&&dh<13?'🟡 মোটামুটি (Asia) — শুধু শক্তিশালী সিগন্যালে':
          '🔴 শান্ত সময় — ট্রেড না নেওয়াই ভালো, সকাল ৭টার পর';
  var se=$('qxai-session'); if(se)se.textContent=ses;
}
setInterval(tickEntry,500);tickEntry();
})();
