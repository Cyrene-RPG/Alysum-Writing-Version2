// Original geometric vector art. No stock images, AI, or external asset calls.
export const ornaments = Object.freeze({
 "Crescent": "M66 9A42 42 0 1 0 89 77A39 39 0 0 1 66 9Z",
 "Sunburst": "M50 28A22 22 0 1 0 50 72A22 22 0 1 0 50 28 M50 3V19 M50 81V97 M3 50H19 M81 50H97 M16 16L28 28 M72 72L84 84 M16 84L28 72 M72 28L84 16",
 "Compass": "M50 4L61 39L96 50L61 61L50 96L39 61L4 50L39 39Z M50 25L75 50L50 75L25 50Z",
 "Mountain": "M4 83L36 24L54 54L67 34L96 83Z M25 44L36 24L46 42L36 37Z",
 "Rose": "M50 80C22 66 11 44 25 30C35 20 45 26 50 35C55 26 65 20 75 30C89 44 78 66 50 80Z M50 35C30 7 80 7 50 35 M50 80V96 M50 87Q25 78 23 94Q41 98 50 87",
 "Botanical": "M50 95Q25 50 50 5 M43 76Q8 72 12 44Q42 42 43 76 M37 51Q65 55 79 25Q48 20 37 51 M47 26Q21 24 25 4Q49 4 47 26",
 "Sword": "M50 3L58 17L54 68H72V75H54V91L60 95H40L46 91V75H28V68H46L42 17Z",
 "Crown": "M10 25L32 45L50 13L68 45L90 25L79 78H21Z M22 86H78",
 "Orbit": "M50 15A35 35 0 1 0 50 85A35 35 0 1 0 50 15 M5 70C-3 48 93 8 96 30C104 52 7 92 5 70Z",
 "Key": "M50 8A20 20 0 1 0 50 48A20 20 0 1 0 50 8 M50 48V91H68V80H60V70H50",
 "Diamond": "M50 4L96 50L50 96L4 50Z M50 18L82 50L50 82L18 50Z",
 "Deco frame": "M17 3H83L97 17V83L83 97H17L3 83V17Z M7 26V7H26 M74 7H93V26 M93 74V93H74 M26 93H7V74",
 "Double frame": "M3 3H97V97H3Z M8 8H92V92H8Z",
 "Flourish": "M4 50Q24 14 50 50Q76 86 96 50 M4 50Q24 86 50 50Q76 14 96 50 M50 38L62 50L50 62L38 50Z"
});
export const textures = ["None","Linen","Fine dots","Diagonal","Starfield","Art Deco","Paper grain"];
const color=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||"")?v:f;
const svgNS="http://www.w3.org/2000/svg";
export function ornamentElement(doc, layer) {
 const svg=doc.createElementNS(svgNS,"svg");svg.setAttribute("viewBox","0 0 100 100");svg.setAttribute("preserveAspectRatio",layer.ornament?.includes("frame")?"none":"xMidYMid meet");svg.setAttribute("aria-hidden","true");Object.assign(svg.style,{width:"100%",height:"100%",display:"block",overflow:"visible"});
 const p=doc.createElementNS(svgNS,"path");p.setAttribute("d",ornaments[layer.ornament]||ornaments.Diamond);const ink=color(layer.color,"#c7b78c");p.setAttribute("fill",layer.vectorFill?"currentColor":"none");p.setAttribute("stroke",ink);p.setAttribute("stroke-width",Math.max(.5,Math.min(8,Number(layer.vectorStroke)||2)));p.setAttribute("stroke-linejoin","round");p.setAttribute("stroke-linecap","round");svg.append(p);return svg;
}
export function textureElement(doc,d) {
 if(!textures.includes(d.coverTexture)||d.coverTexture==="None")return null;
 const svg=doc.createElementNS(svgNS,"svg");svg.setAttribute("viewBox","0 0 1000 1000");svg.setAttribute("preserveAspectRatio","none");svg.setAttribute("aria-hidden","true");Object.assign(svg.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none",zIndex:"-1",opacity:String(Math.max(0,Math.min(100,Number(d.textureOpacity)||0))/100)});
 const ink=color(d.textureColor,"#ffffff"), scale=Math.max(.5,Math.min(3,(Number(d.textureScale)||100)/100));
 const path=(v,w=1)=>{const e=doc.createElementNS(svgNS,"path");e.setAttribute("d",v);e.setAttribute("stroke",ink);e.setAttribute("stroke-width",w);e.setAttribute("fill","none");svg.append(e);};
 const dot=(x,y,r)=>{const e=doc.createElementNS(svgNS,"circle");e.setAttribute("cx",x);e.setAttribute("cy",y);e.setAttribute("r",r);e.setAttribute("fill",ink);svg.append(e);};
 let seed=14231;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 if(d.coverTexture==="Starfield"||d.coverTexture==="Paper grain"){for(let i=0;i<(d.coverTexture==="Starfield"?240:950);i++)dot(rand()*1000,rand()*1000,(.5+rand()*1.5)*scale);}
 else {const step=24*scale;let lines="";for(let i=-1000;i<2000;i+=step){if(d.coverTexture==="Linen")lines+="M"+i+" 0V1000 M0 "+i+"H1000 ";else if(d.coverTexture==="Diagonal")lines+="M"+i+" 0l1000 1000 ";else if(d.coverTexture==="Art Deco")lines+="M"+i+" 0l500 500 -500 500 ";}if(lines)path(lines,d.coverTexture==="Linen"?0.6:1.4);if(d.coverTexture==="Fine dots")for(let x=0;x<1000;x+=step)for(let y=0;y<1000;y+=step)dot(x,y,1.5*scale);}
 return svg;
}
export const coverLayouts=Object.freeze({
 "Fantasy — Gilded kingdom": ["#142b29","#d9bb78","#29453a","Cinzel",38,32,"Double frame","Sword","Linen"],
 "Romance — Rose garden": ["#f3dcd4","#783e50","#f8eee8","Playfair Display",39,32,"Deco frame","Rose","Fine dots"],
 "Thriller — Midnight": ["#111722","#f0eae1","#35202b","Bebas Neue",48,30,"Deco frame","Key","Diagonal"],
 "Sci-fi — Deep orbit": ["#101c36","#b9e9fa","#283b65","Orbitron",32,34,"Deco frame","Orbit","Starfield"],
 "Horror — Dark moon": ["#21191f","#d9c1b2","#482128","Cormorant Garamond",44,32,"Double frame","Crescent","Paper grain"],
 "Literary — Botanical": ["#ede5cf","#35483c","#d2d8c3","Cormorant Garamond",43,30,"Double frame","Botanical","Linen"],
 "Adventure — Summit": ["#193d50","#f5dfad","#416b72","Cinzel",36,31,"Deco frame","Mountain","Paper grain"]
});
export function layoutPatch(name,d){
 const p=coverLayouts[name];if(!p)return null;
 const [bg,ink,end,font,size,y,frame,motif,texture]=p;
 const ornament=(key,x,top,width,height)=>({kind:"ornament",face:"front",ornament:key,x,y:top,width,height,angle:0,color:ink,vectorStroke:1.4,opacity:100,locked:false,hidden:false});
 return {coverColor:bg,ink,endColor:end,matchingColor:bg,matchingInk:ink,gradient:true,autoCoverPalette:false,coverFont:font,backFont:font,spineFont:font,titleSize:size,titleY:Math.max(32,y),coverAlign:"center",coverTexture:texture,textureColor:ink,textureOpacity:5,textureScale:100,backFrame:"Double line",backFrameColor:ink,backFrameFinish:"Solid",backFramePosition:"Safe area",backFrameWeight:.75, layers:[{...ornament(frame,6,5,88,90),vectorStroke:.7}]};
}
