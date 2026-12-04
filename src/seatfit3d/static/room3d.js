function boxTrace(center, size, color, opacity = 1, name = "Salle") {
  const [width, depth, height] = size;
  const vertices = [
    [-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1],
  ].map(([x, y, z]) => [
    center[0] + x * width / 2,
    center[1] + y * depth / 2,
    center[2] + z * height / 2,
  ]);
  const faces = [
    [0, 2, 1], [1, 2, 3], [4, 5, 6], [5, 7, 6],
    [0, 1, 4], [1, 5, 4], [2, 6, 3], [3, 6, 7],
    [0, 4, 2], [2, 4, 6], [1, 3, 5], [3, 7, 5],
  ];
  return {
    type: "mesh3d", name, color, opacity, hoverinfo: "skip",
    x: vertices.map(point => point[0]),
    y: vertices.map(point => point[1]),
    z: vertices.map(point => point[2]),
    i: faces.map(face => face[0]), j: faces.map(face => face[1]), k: faces.map(face => face[2]),
  };
}

function drawOrbit(actors, rise, pitch, screen, gap) {
  const traces = [
    boxTrace([0,180,-5],[320,570,10],"#302632"),
    boxTrace([0,0,rise/2],[290,80,Math.max(1,rise)],"#594450"),
    boxTrace([0,431,(220+screen)/2],[240,2,220-screen],"#ffdda8",1,"Écran"),
  ];
  actors.forEach((actor,index)=>{
    const depth=index===0?pitch:0;
    const height=index===0?45:45+rise;
    traces.push(boxTrace([0,depth+4,height-4],[52,48,8],"#924259"),
      boxTrace([0,depth-20,height+20],[52,6,42],"#84374c"),
      boxTrace([0,depth,height-25],[12,20,40],"#554952"));
    traces.push({
      type:"mesh3d",name:index===0?"Spectateur avant":"Spectateur arrière",
      x:actor.v.map(v=>v[0]),y:actor.v.map(v=>depth+v[2]),z:actor.v.map(v=>height+v[1]),
      i:actor.f.map(f=>f[0]),j:actor.f.map(f=>f[1]),k:actor.f.map(f=>f[2]),
      color:index===0?"#8dbeb2":"#dfad88",hoverinfo:"skip",
      lighting:{ambient:.5,diffuse:.8,roughness:.8}
    });
  });
  const rear=actors[1].profile;
  traces.push({type:"scatter3d",mode:"lines",x:[rear.eyeX,0],y:[rear.eye[0],430],
    z:[45+rise+rear.eye[1],screen],line:{color:gap<0?"#ff9379":"#a8e8b9",width:6},hoverinfo:"skip"});
  const axis={visible:false};
  return Plotly.react("orbit",traces,{
    paper_bgcolor:"#211c24",margin:{l:0,r:0,t:0,b:0},showlegend:false,uirevision:"auditorium",
    scene:{aspectmode:"data",dragmode:"orbit",xaxis:axis,yaxis:axis,zaxis:axis,
      camera:{eye:{x:1.65,y:-1.1,z:.75}}}
  },{responsive:true,displayModeBar:false,scrollZoom:true});
}
