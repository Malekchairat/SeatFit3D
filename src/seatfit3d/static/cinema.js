"use strict";
const el = id => document.getElementById(id);
const labels = {upright:"Assis droit", forward:"Penché en avant", reclined:"Incliné en arrière", other:"Autre morphologie · assis droit"};
const profiles = {};
const images = {};
const targetX = 430;
function clearance(front, rear, rise, pitch, screen) {
  return sightlineMargin(front,rear,rise,pitch,screen);
}
function proposedRise(front, rear, pitch, screen) {
  for (let rise=0; rise<=65; rise++) if (clearance(front,rear,rise,pitch,screen)>=2) return rise;
  return null;
}
let drawing = 0;
async function draw() {
  const ticket = ++drawing;
  if (!profiles[el("front").value]) return;
  const ids = ["front","rear"];
  const keys = ids.map(id=>el(id).value+"?tilt="+el(id+"Angle").value);
  for(const id of ids) el(id+"AngleLabel").textContent=el(id+"Angle").value+"°";
  let actors;
  try {actors = await Promise.all(keys.map(loadSeatMesh));}
  catch(error){if(ticket===drawing)el("verdict").textContent=error.message;return;}
  if(ticket!==drawing)return;
  const [front,rear] = actors.map(actor=>actor.profile);
  const rise=Number(el("rise").value), pitch=Number(el("pitch").value), screen=Number(el("screen").value);
  for(const key of ["rise","pitch","screen"]) el(key+"Val").textContent=el(key).value+" cm";
  const gap=clearance(front,rear,rise,pitch,screen), proposed=proposedRise(front,rear,pitch,screen);
  if(!el("seatView").hidden) renderSeatView(keys[0],rear,rise,pitch,screen);
  if(!el("orbit").hidden) drawOrbit(actors,rise,pitch,screen,gap);
  el("verdict").textContent=gap<0?"Le bas de l’écran est masqué.":"Le bas de l’écran est visible.";
  const formatted=Math.abs(gap).toLocaleString("fr-FR",{maximumFractionDigits:1});
  el("detail").textContent=(gap<0?"La tête dépasse la ligne du regard de ":"La ligne du regard passe au-dessus de la tête de ")+formatted+" cm.";
  el("adjust").disabled=proposed===null || rise===proposed;
  el("adjust").textContent=proposed===null?"Marge de 2 cm hors plage":"Tester le gradin à "+proposed+" cm";
  el("adjust").onclick=()=>{el("rise").value=proposed;draw();};
  const canvas=el("view"), w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
  canvas.width=w*dpr;canvas.height=h*dpr;const c=canvas.getContext("2d");c.scale(dpr,dpr);
  const s=Math.min((w-30)/510,(h-42)/230);
  const X=x=>15+(x+50)*s, Y=y=>h-24-y*s;
  const beam=c.createLinearGradient(X(0),0,X(targetX),0);
  beam.addColorStop(0,"rgba(239,196,136,.01)");beam.addColorStop(1,"rgba(239,196,136,.19)");
  c.fillStyle=beam;c.beginPath();c.moveTo(X(-36),Y(192));c.lineTo(X(targetX),Y(220));c.lineTo(X(targetX),Y(screen));c.closePath();c.fill();
  function line(a,b,color,width=2){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(X(a[0]),Y(a[1]));c.lineTo(X(b[0]),Y(b[1]));c.stroke();}
  function body(key,offset,height){const [l,b,r,t]=actors[key].profile.bounds;c.drawImage(actors[key].image,X(offset+l),Y(height+t),(r-l)*s,(t-b)*s);}
  line([-45,rise],[pitch-44,rise],"#776472");line([pitch-44,rise],[pitch-44,0],"#776472");line([pitch-44,0],[targetX+10,0],"#776472");
  for(const [key,x,y] of [[1,0,45+rise],[0,pitch,45]]){
    line([x-18,y],[x+30,y],"#bf596f",8);line([x-18,y],[x-26,y+39],"#973d53",7);
    line([x+3,y-4],[x+3,y-43],"#766a70",4);body(key,x,y);
  }
  line([targetX,screen],[targetX,220],"#f9edce",6);
  const eye=[rear.eye[0],rear.eye[1]+45+rise];
  line(eye,[targetX,screen],gap<0?"#ff9484":"#aee9c0",2.5);
  c.fillStyle="#fff";c.beginPath();c.arc(X(eye[0]),Y(eye[1]),3,0,2*Math.PI);c.fill();
  c.font="12px Segoe UI";c.fillText("Écran",X(targetX)-38,Y(218));c.fillText("Arrière",X(-15),h-7);c.fillText("Avant",X(pitch-12),h-7);
  const params=new URLSearchParams();
  for(const id of ["front","rear","rise","pitch","screen","error"])params.set(id,el(id).value);
  for(const side of ["front","rear"])params.set(side+"Angle",el(side+"Angle").value);
  el("roomLink").href="/?"+params;
  el("labLink").href="/atelier?"+params;
  if(!el("study").hidden) renderStudy(rise,pitch,screen);
}

function renderStudy(rise,pitch,screen){
  const tolerance=Number(el("error").value);
  el("errorVal").textContent="± "+tolerance+" cm";
  const rows=audienceStudy(profiles,rise,pitch,screen,tolerance);
  const count=status=>rows.filter(row=>row.status===status).length;
  el("coverage").textContent=count("Visible")+" configurations visibles sur "+rows.length+" malgré les erreurs simulées. "+count("Incertain")+" incertaines et "+count("Masqué")+" masquées.";
  const matrix=el("matrix");matrix.replaceChildren();
  const keys=Object.keys(profiles);
  const header=matrix.createTHead().insertRow();
  for(const title of ["Avant ↓ / Arrière →",...keys.map(k=>labels[k])]){
    const th=document.createElement("th");th.textContent=title;header.append(th);
  }
  const tbody=matrix.createTBody();
  for(const frontKey of keys){
    const tr=tbody.insertRow();const th=document.createElement("th");th.textContent=labels[frontKey];tr.append(th);
    for(const row of rows.filter(item=>item.frontKey===frontKey)){
      const button=document.createElement("button");
      button.className="cell "+({Visible:"clear",Incertain:"uncertain","Masqué":"blocked"}[row.status]);
      button.textContent=row.status+" · "+row.margin.toFixed(1)+" cm";
      button.title="Marge simulée de "+row.lower.toFixed(1)+" à "+row.upper.toFixed(1)+" cm";
      button.setAttribute("aria-pressed",String(frontKey===el("front").value && row.rearKey===el("rear").value));
      button.onclick=()=>{el("front").value=frontKey;el("rear").value=row.rearKey;for(const side of ["front","rear"])el(side).dispatchEvent(new Event("change"));draw();el("verdict").scrollIntoView({block:"center"});};
      tr.insertCell().append(button);
    }
  }
  el("downloadStudy").onclick=()=>{
    const csv=["avant;arriere;gradin_cm;espacement_cm;bas_ecran_cm;erreur_cm;marge_cm;min_cm;max_cm;statut",
      ...rows.map(r=>[labels[r.frontKey],labels[r.rearKey],rise,pitch,screen,tolerance,r.margin.toFixed(2),r.lower.toFixed(2),r.upper.toFixed(2),r.status].join(";"))].join("\r\n");
    const url=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download="SeatFit3D-etude-salle.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
}
async function init(){
  const views={orbitMode:"orbit",profileMode:"view",seatMode:"seatView"};
  for(const [button,view] of Object.entries(views)){
    el(button).onclick=()=>{
      for(const [id,panel] of Object.entries(views)){
        el(panel).hidden=panel!==view;
        el(id).setAttribute("aria-pressed",String(id===button));
      }
      el("projectionNote").hidden=view!=="seatView";draw();
    };
  }
  const lab=location.pathname==="/atelier";
  el("study").hidden=!lab;
  el(lab?"labLink":"roomLink").setAttribute("aria-current","page");
  if(lab){
    document.querySelector("h1").textContent="Qui voit l’écran ?";
    document.querySelector(".intro").textContent="Compare les postures et les morphologies, puis vérifie si une erreur de mesure change le verdict.";
  }
  const response=await fetch("/api/cinema");if(!response.ok)throw Error("Ouvre le projet avec ton fichier SMPL pour afficher les spectateurs.");
  Object.assign(profiles,await response.json());
  for(const [key,profile] of Object.entries(profiles)){
    const img=new Image();img.src=profile.image;await img.decode();images[key]=img;
    for(const field of ["front","rear"])el(field).add(new Option(labels[key],key));
  }
  const params=new URLSearchParams(location.search);
  for(const id of ["front","rear","rise","pitch","screen","error"]){
    const field=el(id),value=params.get(id);
    if(value!==null && (field.type==="range" ? Number.isFinite(Number(value)) : Object.hasOwn(profiles,value)))field.value=value;
    field.addEventListener("input",draw);
  }
  const defaults={upright:0,forward:12,reclined:-8,other:0};
  for(const side of ["front","rear"]){
    const angle=el(side+"Angle");
    angle.value=lab ? defaults[el(side).value] : (params.get(side+"Angle") ?? defaults[el(side).value]);
    angle.closest("label").hidden=lab;
    el(side).addEventListener("change",()=>{angle.value=defaults[el(side).value];draw();});
    angle.addEventListener("change",draw);
    angle.addEventListener("input",()=>el(side+"AngleLabel").textContent=angle.value+"°");
  }
  window.addEventListener("resize",draw);draw();
}
init().catch(error=>el("verdict").textContent=error.message);
