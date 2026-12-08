// Original geometric publishing layouts. No external imagery or generation service.
export const ornaments = Object.freeze({
    "Fine rule": '<path d="M0 50H100"/>',
    "Double rule": '<path d="M0 44H100M0 56H100"/>',
    "Diamond divider": '<path d="M0 50H42M58 50H100M50 43L57 50 50 57 43 50Z"/>',
    "Fine frame": '<rect x="2" y="2" width="96" height="96"/>',
    "Double frame": '<rect x="2" y="2" width="96" height="96"/><rect x="6" y="6" width="88" height="88"/>',
    "Corner marks": '<path d="M2 20V2H20M80 2H98V20M98 80V98H80M20 98H2V80"/>',
    "Deco frame": '<path d="M12 2H88L98 12V88L88 98H12L2 88V12Z M17 6H83L94 17V83L83 94H17L6 83V17Z"/>',
    "Orbital rings": '<circle cx="50" cy="50" r="38"/><ellipse cx="50" cy="50" rx="47" ry="14" transform="rotate(-35 50 50)"/>',
    "Arch": '<path d="M12 98V40A38 38 0 0 1 88 40V98M19 98V40A31 31 0 0 1 81 40V98"/>',
    "Sunburst": '<circle cx="50" cy="50" r="20"/><path d="M50 3V21M50 79V97M3 50H21M79 50H97M17 17L30 30M70 70L83 83M17 83L30 70M70 30L83 17"/>',
});
const templates = [
    {id:"literary",name:"Literary • The clothbound",bg:"#233c37",end:"#152925",ink:"#e8d4a0",font:"Georgia",align:"center",size:36,y:30,orn:"Double frame",accent:"#bda778",layout:"frame",sample:"The Quiet Hours"},
    {id:"romance",name:"Romance • Modern classic",bg:"#f4e9e1",end:"#e2c9c5",ink:"#642e43",font:"Georgia",align:"center",size:42,y:31,orn:"Diamond divider",accent:"#9e6e74",layout:"divider",sample:"All Our Summers"},
    {id:"thriller",name:"Thriller • The signal",bg:"#141a20",end:"#283039",ink:"#f2f0e8",font:"Arial",align:"left",size:44,y:23,orn:"Fine rule",accent:"#d14b3e",layout:"signal",sample:"AFTER MIDNIGHT"},
    {id:"fantasy",name:"Fantasy • Gilded archive",bg:"#1d2338",end:"#33263c",ink:"#e5cb92",font:"Palatino",align:"center",size:37,y:33,orn:"Deco frame",accent:"#c6a365",layout:"frame",sample:"The Ninth Kingdom"},
    {id:"scifi",name:"Sci-fi • Orbital",bg:"#0d2430",end:"#132b3b",ink:"#d8eef0",font:"Arial",align:"center",size:34,y:49,orn:"Orbital rings",accent:"#82b6be",layout:"orbit",sample:"Beyond the Silence"},
    {id:"memoir",name:"Memoir • Paper edition",bg:"#eae3d4",end:"#d8cdb9",ink:"#282d2b",font:"Georgia",align:"left",size:37,y:28,orn:"Double rule",accent:"#777c6b",layout:"signal",sample:"A Place to Begin"},
    {id:"horror",name:"Horror • The black archive",bg:"#161416",end:"#302024",ink:"#e5d7c6",font:"Georgia",align:"center",size:40,y:32,orn:"Arch",accent:"#86535a",layout:"frame",sample:"The Hollow House"},
    {id:"poetry",name:"Poetry • Negative space",bg:"#e8e9e2",end:"#d2d9d0",ink:"#35443c",font:"Georgia",align:"center",size:31,y:38,orn:"Fine rule",accent:"#829387",layout:"divider",sample:"Small Eternities"},
];
export const coverTemplates = Object.freeze(templates.map(t=>Object.freeze(t)));
export function ornamentSvg(name,color="#c7b78c",weight=1.2) {
    if(!Object.hasOwn(ornaments,name))return "";
    color=/^#[0-9a-f]{6}$/i.test(color)?color:"#c7b78c";
    weight=Number.isFinite(weight)?Math.max(.3,Math.min(5,weight)):1.2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" fill="none" stroke="'+color+'" stroke-width="'+weight+'" vector-effect="non-scaling-stroke" aria-hidden="true">'+ornaments[name]+'</svg>';
}
export function ornamentLayer(name,face="front",color="#c7b78c",position={}) {
    return {kind:"ornament",ornament:name,face,color,x:15,y:65,width:70,height:4,angle:0,strokeWeight:1.2,opacity:100,...position};
}
export function templatePatch(id,d) {
    const t=coverTemplates.find(t=>t.id===id);
    if(!t)throw new Error("Unknown cover template");
    const frame=t.layout==="frame",orbit=t.layout==="orbit",signal=t.layout==="signal";
    const front=ornamentLayer(t.orn,"front",t.accent,frame?{x:5,y:4,width:90,height:92}:orbit?{x:29,y:8,width:42,height:28}:signal?{x:8,y:14,width:45,height:3}:{x:32,y:64,width:36,height:4});
    const back=ornamentLayer("Fine rule","back",t.accent,{x:10,y:12,width:80,height:2});
    return {coverColor:t.bg,endColor:t.end,ink:t.ink,matchingColor:t.bg,matchingInk:t.ink,gradient:true,autoCoverPalette:false,coverFont:t.font,spineFont:t.font,backFont:t.font,coverAlign:t.align,titleSize:t.size,titleY:t.y,coverTemplateId:t.id,layers:[...d.layers,front,back]};
}
export function templateThumbnail(t) {
    const safe=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const patch=templatePatch(t.id,{layers:[]}), o=patch.layers[0], x=t.align==="left"?8:50;
    const words=t.sample.split(" "),lines=words.length>2?[words.slice(0,-1).join(" "),words.at(-1)]:words;
    return '<svg viewBox="0 0 100 150" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="150" fill="'+t.bg+'"/><g transform="translate('+o.x+' '+o.y*1.5+') scale('+o.width/100+' '+o.height*1.5/100+')" fill="none" stroke="'+t.accent+'" stroke-width="1">'+ornaments[t.orn]+'</g><g fill="'+t.ink+'" font-family="'+t.font+'" text-anchor="'+(t.align==="left"?"start":"middle")+'" font-size="11">'+lines.map((line,i)=>'<text x="'+x+'" y="'+(t.y*1.5+10+i*13)+'">'+safe(line)+'</text>').join("")+'</g><text x="'+x+'" y="134" fill="'+t.ink+'" font-family="Arial" font-size="5" text-anchor="'+(t.align==="left"?"start":"middle")+'" letter-spacing="1">AUTHOR NAME</text></svg>';
}
