"use strict";

const seatMeshes = new Map();
let renderVersion = 0;

function loadSeatMesh(key) {
  if (!seatMeshes.has(key)) {
    const request = fetch("/api/cinema/mesh/" + key).then(response => {
      if (!response.ok) throw new Error("Le maillage du spectateur est indisponible.");
      return response.json();
    }).then(mesh => {
      // The observer is behind the front spectator, looking toward positive Z.
      const image = new Image();
      image.src = mesh.profile.image;
      return image.decode().then(()=>({image, profile:mesh.profile, v: mesh.v, f: mesh.f.sort((a,b) =>
        b.reduce((sum,i)=>sum+mesh.v[i][2],0) - a.reduce((sum,i)=>sum+mesh.v[i][2],0))}));
    }).catch(error => {seatMeshes.delete(key); throw error;});
    if (seatMeshes.size >= 12) seatMeshes.delete(seatMeshes.keys().next().value);
    seatMeshes.set(key, request);
  }
  return seatMeshes.get(key);
}

async function renderSeatView(key, rear, rise, pitch, screenBottom) {
  const version = ++renderVersion;
  const canvas = document.getElementById("seatView");
  const note = document.getElementById("projectionNote");
  try {
    const mesh = await loadSeatMesh(key);
    if (version !== renderVersion || canvas.hidden) return;
    const eyeY = 45 + rise + rear.eye[1];
    const eyeZ = rear.eye[0];
    const screenDistance = 430 - eyeZ;
    const screenWidth = 240, screenTop = 220;
    const screenHeight = screenTop - screenBottom;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpi = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w*dpi; canvas.height = h*dpi;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpi,dpi);
    const scale = Math.min(w/340, h/205);
    const centerX = w/2, centerY = h*.46;
    const midY = (screenTop + screenBottom)/2;
    const px = x => centerX + x*scale;
    const py = y => centerY - (y-midY)*scale;
    const left = -screenWidth/2;
    const top = py(screenTop), bottom = py(screenBottom);
    const glow = ctx.createRadialGradient(centerX,centerY,0,centerX,centerY,w*.65);
    glow.addColorStop(0,"#70584c");glow.addColorStop(1,"#17141d");
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    ctx.fillStyle="#171317";ctx.fillRect(px(left)-5,top-5,screenWidth*scale+10,bottom-top+10);
    const light = ctx.createLinearGradient(0,top,0,bottom);
    light.addColorStop(0,"#a2c3cf");light.addColorStop(.7,"#f6ddad");light.addColorStop(1,"#dab086");
    ctx.fillStyle=light;ctx.fillRect(px(left),top,screenWidth*scale,bottom-top);
    ctx.fillStyle="#fff3d9";ctx.fillRect(px(left),bottom-2,screenWidth*scale,2);

    // Project each mesh vertex through the rear eyes onto the plane of the screen.
    const projected = mesh.v.map(([x,y,z]) => {
      const factor = screenDistance/(pitch+z-eyeZ);
      return [rear.eyeX+(x-rear.eyeX)*factor,eyeY+(45+y-eyeY)*factor];
    });
    const mask=document.createElement("canvas");
    mask.width=240; mask.height=Math.max(1,Math.round(screenHeight));
    const maskCtx=mask.getContext("2d",{willReadFrequently:true});
    const silhouette = new Path2D();
    for(const [a,b,c] of mesh.f){
      const [u,v,t]=[projected[a],projected[b],projected[c]];
      // Uniform winding lets overlapping projected faces form one solid mask.
      const positive=(v[0]-u[0])*(t[1]-u[1])-(v[1]-u[1])*(t[0]-u[0])>=0;
      const second=positive?v:t, third=positive?t:v;
      silhouette.moveTo(u[0],u[1]);silhouette.lineTo(second[0],second[1]);silhouette.lineTo(third[0],third[1]);silhouette.closePath();
    }
    ctx.save();ctx.translate(centerX,py(0));ctx.scale(scale,-scale);
    ctx.fillStyle="#26212b";ctx.fill(silhouette);ctx.restore();
    maskCtx.translate(-left,screenTop);maskCtx.scale(1,-1);maskCtx.fill(silhouette);
    const pixels=maskCtx.getImageData(0,0,mask.width,mask.height).data;
    let covered=0;
    for(let i=3;i<pixels.length;i+=4) covered+=pixels[i]/255;
    const fraction=100*covered/(mask.width*mask.height);
    note.textContent=fraction.toLocaleString("fr-FR",{maximumFractionDigits:1})+
      " % de la surface de l’écran masquée par le spectateur devant · estimation sur un écran simulé de 2,40 m de large.";
  } catch(error){
    if(version===renderVersion) note.textContent=error.message;
  }
}
