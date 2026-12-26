import { imageTreatment } from "./book-museum-art.js?v=1";
import { ornamentElement, textureElement } from "./book-cover-assets.js?v=1";
import { loadCoverFonts } from "./book-cover-fonts.js";
import { escapeText as esc, fontStyle } from "./book-interior.js";

export function coverSize(d, count) {
    const leaves = Math.ceil(count / 2) * 2;
    const spine = d.manualSpine ? d.spine : leaves * d.caliper;
    return { spine, width: 2 * d.width + spine + 2 * d.bleed, height: d.height + 2 * d.bleed };
}

export function drawCover(doc, d, count, guides) {
    const size = coverSize(d, count);
    loadCoverFonts(doc,d);
    doc.head.querySelector("style").textContent = `
        ${fontStyle(d)}
        *{box-sizing:border-box}body{margin:0;background:#3f3c38}
        .wrap{position:relative;overflow:hidden;width:${size.width}in;height:${size.height}in;margin:18px auto;background:${!d.jacket && d.frontArtwork && d.matchingColor ? d.matchingColor : d.gradient ? "linear-gradient(135deg," + d.coverColor + "," + d.endColor + ")" : d.coverColor};color:${d.ink};font-family:"${String(d.coverFont||d.font).replace(/[^a-zA-Z0-9 _-]/g,"")}",serif;isolation:isolate;box-shadow:0 12px 28px #0006}
        .face{position:absolute;top:${d.bleed}in;height:${d.height}in;width:${d.width}in}
        .back{left:${d.bleed}in}.front{right:${d.bleed}in}
        ${!d.jacket && d.matchingColor ? `.back,.spine{background:${d.matchingColor};color:${d.matchingInk || d.ink}}` : ""}
        .jacket{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1}
        .title,.byline,.blurb,.layer{position:absolute;white-space:pre-wrap;overflow-wrap:anywhere;margin:0}
        .title,.byline{left:8%;width:84%;text-align:${d.coverAlign}}
        .title{top:${d.titleY}%;font-size:${d.titleSize}pt;line-height:1.05}.byline{bottom:9%;font-size:16pt}
        .blurb{left:10%;width:80%;top:20%;font:12pt/1.45 "${String(d.backFont||d.coverFont||d.font).replace(/[^a-zA-Z0-9 _-]/g,"")}",serif}
        .spine{position:absolute;left:${d.bleed + d.width}in;top:${d.bleed}in;width:${size.spine}in;height:${d.height}in;display:grid;place-items:center;overflow:hidden}
        .spine span{font-family:"${String(d.spineFont||d.coverFont||d.font).replace(/[^a-zA-Z0-9 _-]/g,"")}",serif;writing-mode:vertical-rl;white-space:nowrap;position:absolute;left:${d.spineX??50}%;top:${d.spineY??50}%;transform:translate(-50%,-50%);font-size:${d.spineSize??14}pt}
        .guides{position:absolute;inset:0;border:1px dashed #d35959;pointer-events:none}.guides:after{content:"";position:absolute;inset:.25in;border:1px dotted #39a2a1}
        @page{size:${size.width}in ${size.height}in;margin:0}
        @media print{body{zoom:1!important;background:white}.wrap{margin:0;box-shadow:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}.guides{display:none}}
    `;
    doc.body.innerHTML = `<article class="wrap"><div class="face back"><p class="blurb">${esc(d.blurb)}</p></div><div class="spine"><span>${esc(d.spineLabel)}</span></div><div class="face front"><h1 class="title">${esc(d.title)}</h1><p class="byline">${esc(d.author)}</p></div></article>`;
    const wrap = doc.querySelector(".wrap");
    const texture=textureElement(doc,d);if(texture)wrap.prepend(texture);
    const back=wrap.querySelector(".back"), blurb=back.querySelector(".blurb");
    if(d.backArtwork){
        const img=doc.createElement("img");img.src=d.backArtwork;img.alt="";back.style.overflow="hidden";
        Object.assign(img.style,{position:"absolute",inset:"0",width:"100%",height:"100%",objectFit:"cover",objectPosition:(d.backX??50)+"% "+(d.backY??50)+"%",opacity:(d.backOpacity??30)/100,filter:"blur("+(d.backBlur??0)+"px)",transform:"scale("+((d.backZoom??100)/100)+")",pointerEvents:"none"});
        const masks={"Fade top":"linear-gradient(to bottom,transparent,black 75%)","Fade bottom":"linear-gradient(to top,transparent,black 75%)","Fade left":"linear-gradient(to right,transparent,black 75%)","Fade right":"linear-gradient(to left,transparent,black 75%)","Soft edges":"radial-gradient(ellipse,black 35%,transparent 75%)"};
        if(masks[d.backFade]){img.style.maskImage=masks[d.backFade];img.style.webkitMaskImage=masks[d.backFade];}
        back.prepend(img);
    }
    if(d.backFrame && d.backFrame!=="None"){
        const pad=d.backFramePadding??5, weight=d.backFrameWeight??2,color=d.backFrameColor||"#c7b78c";
        const frame=doc.createElement("div");Object.assign(frame.style,{position:"absolute",left:"max(.25in, 6%)",right:"max(.25in, 6%)",top:"max(.25in, 6%)",bottom:"max(.25in, 6%)",padding:"0",display:"flex",alignItems:"center",justifyContent:"center",color:"inherit"});
        Object.assign(blurb.style,{position:"relative",left:"auto",top:"auto",width:(100-2*Math.max(9,pad+4))+"%",maxHeight:"84%",overflow:"visible"});
        back.insertBefore(frame,blurb);frame.append(blurb);
        const svg=doc.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 100 100");svg.setAttribute("preserveAspectRatio","none");Object.assign(svg.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none",overflow:"visible"});
        const paths={
          "Classic":"M2 2H98V98H2Z",
          "Double line":"M2 2H98V98H2Z M5 5H95V95H5Z",
          "Art Deco":"M12 2H88L98 12V88L88 98H12L2 88V12Z M6 22V6H22 M78 6H94V22 M94 78V94H78 M22 94H6V78",
          "Gothic":"M2 98V18Q2 8 12 8Q22 8 25 2Q28 8 38 8H62Q72 8 75 2Q78 8 88 8Q98 8 98 18V98Z",
          "Victorian":"M15 2H85Q85 15 98 15V85Q85 85 85 98H15Q15 85 2 85V15Q15 15 15 2Z M7 7Q20 7 7 20 M93 7Q80 7 93 20 M7 93Q20 93 7 80 M93 93Q80 93 93 80",
          "Celtic":"M2 6L6 2L10 6L6 10Z M90 6L94 2L98 6L94 10Z M2 94L6 90L10 94L6 98Z M90 94L94 90L98 94L94 98Z M10 4H90 M10 96H90 M4 10V90 M96 10V90",
          "Fantasy vines":"M2 98Q15 85 2 72Q15 60 2 48Q15 36 2 24Q15 12 2 2H98Q85 12 98 24Q85 36 98 48Q85 60 98 72Q85 85 98 98Z",
          "Royal diamonds":"M2 2H98V98H2Z M45 2L50 -3L55 2L50 7Z M45 98L50 93L55 98L50 103Z",
          "Sci-fi circuit":"M2 30V10L10 2H35L40 7H60L65 2H90L98 10V30 M98 70V90L90 98H65L60 93H40L35 98H10L2 90V70 M2 36V64 M98 36V64",
          "Industrial":"M2 2H98V98H2Z M2 7L7 2 M2 10L10 2 M90 98L98 90 M93 98L98 93",
          "Minimal corners":"M2 20V2H20 M80 2H98V20 M98 80V98H80 M20 98H2V80",
          "Rounded":"M12 2H88Q98 2 98 12V88Q98 98 88 98H12Q2 98 2 88V12Q2 2 12 2Z",
          "Oval":"M15 2H85Q98 2 98 15V85Q98 98 85 98H15Q2 98 2 85V15Q2 2 15 2Z",
          "Stars":"M2 2H98V98H2Z M50 -3L52 0L56 2L52 4L50 7L48 4L44 2L48 0Z",
          "Moon phases":"M2 2H98V98H2Z M45 2Q50 -7 55 2Q50 -2 45 2Z M45 98Q50 107 55 98Q50 102 45 98Z",
          "Baroque":"M2 20Q20 20 10 10Q0 0 20 2H80Q100 0 90 10Q80 20 98 20V80Q80 80 90 90Q100 100 80 98H20Q0 100 10 90Q20 80 2 80Z",
          "Geometric":"M15 2H85L98 15V85L85 98H15L2 85V15Z M20 5H80L95 20V80L80 95H20L5 80V20Z"
        };
        const path=doc.createElementNS(svg.namespaceURI,"path");path.setAttribute("d",paths[d.backFrame]||paths.Classic);path.setAttribute("fill","none");path.setAttribute("stroke",color);
        if(d.backFrameFinish==="Chrome"){
            const ns=svg.namespaceURI, defs=doc.createElementNS(ns,"defs"), gradient=doc.createElementNS(ns,"linearGradient");
            const id="back-frame-chrome";gradient.setAttribute("id",id);gradient.setAttribute("x1","0%");gradient.setAttribute("y1","0%");gradient.setAttribute("x2","100%");gradient.setAttribute("y2","100%");
            const valid=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||"")?v:f, tint=valid(color,"#c7b78c"), hi=valid(d.backFrameHighlight,"#ffffff");
            const mix=(a,b,p)=>"rgb("+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-p)+parseInt(b.slice(i,i+2),16)*p)).join(",")+")";
            const bright=mix(tint,hi,(d.backFrameShine??75)/100),dark=mix(tint,"#101018",(d.backFrameReflection??80)/100);
            for(const [offset,value] of [[0,bright],[.18,tint],[.34,dark],[.48,bright],[.52,dark],[.72,tint],[.87,bright],[1,tint]]){const stop=doc.createElementNS(ns,"stop");stop.setAttribute("offset",offset);stop.setAttribute("stop-color",value);gradient.append(stop);}defs.append(gradient);svg.append(defs);path.setAttribute("stroke","url(#"+id+")");
        }path.setAttribute("stroke-width",weight);path.setAttribute("vector-effect","non-scaling-stroke");svg.append(path);frame.append(svg);
        if(d.backFramePosition==="Bleed edge"||d.backFramePosition==="Trim edge"){
            const bleed=d.backFramePosition==="Bleed edge"?d.bleed:0;
            const edge=doc.createElement("div");Object.assign(edge.style,{position:"absolute",left:-bleed+"in",top:-bleed+"in",bottom:-bleed+"in",right:"0",pointerEvents:"none"});
            svg.style.inset="0";edge.append(svg);back.append(edge);back.style.overflow="visible";
        }
        const fit=()=>{let size=12;blurb.style.fontSize=size+"pt";while(blurb.scrollHeight>frame.clientHeight*.82&&size>8){size-=.25;blurb.style.fontSize=size+"pt";}if(blurb.scrollHeight>frame.clientHeight*.82){blurb.style.outline="1px dashed #d35959";blurb.title="Back text exceeds frame; shorten the blurb or use a larger trim.";}};fit();doc.fonts.ready.then(()=>{if(blurb.isConnected)fit();});
    }
    if(d.spineFinish==="Chrome"){
        const rgb=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||"")?v:f;
        const tint=rgb(d.spineTint,"#b4c3d1"),hi=rgb(d.spineHighlight,"#ffffff"),s=(d.spineShine??75),r=(d.spineReflection??80);
        const span=wrap.querySelector(".spine span");
        const mix=(a,b,p)=>"rgb("+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-p/100)+parseInt(b.slice(i,i+2),16)*p/100)).join(",")+")";
        const bright=mix(tint,hi,s),dark=mix(tint,"#0c141e",r);
        Object.assign(span.style,{backgroundImage:"linear-gradient(90deg,"+bright+" 0%,"+tint+" 35%,"+bright+" 48%,"+dark+" 52%,"+tint+" 80%,"+bright+" 100%)",backgroundClip:"text",webkitBackgroundClip:"text",webkitTextFillColor:"transparent"});
    }
    if (d.frontArtwork && !d.jacket) {
        const front = wrap.querySelector(".front");
        front.querySelectorAll(".title,.byline").forEach(el => el.remove());
        const img = doc.createElement("img"); img.src = d.frontArtwork; img.alt = "Front cover artwork"; img.className="front-artwork"; img.draggable=false; front.style.overflow="hidden"; front.style.cursor="grab"; front.style.touchAction="none"; front.style.userSelect="none";
        Object.assign(img.style, {position:"absolute",inset:"0",width:"100%",height:"100%",objectFit:d.frontFit==="Fit"?"contain":"cover",transform:`translate(${d.frontX||0}%,${d.frontY||0}%) scale(${(d.frontZoom||100)/100})`,pointerEvents:"none",touchAction:"none",userSelect:"none"});
        front.prepend(img);
    }
    if (d.jacket) {
        const img = doc.createElement("img");
        img.className = "jacket";
        img.src = d.jacket;
        img.style.objectPosition = d.imageX + "% " + d.imageY + "%";
        wrap.prepend(img);
    }
    for (const [index, layer] of d.layers.entries()) {
        if(layer.hidden===true)continue;
        const el = doc.createElement(layer.kind === "image" ? "img" : "div");
        el.className = "layer";
        el.dataset.layerIndex = index;
        el.style.touchAction = "none";
        el.style.cursor = layer.locked===true?"default":"move";
        if(typeof layer.opacity==="number"&&Number.isFinite(layer.opacity)&&layer.opacity!==100)el.style.opacity=String(Math.max(0,Math.min(100,layer.opacity))/100);
        Object.assign(el.style, {
            left: layer.x + "%",
            top: layer.y + "%",
            width: layer.width + "%",
            transform: `rotate(${layer.angle}deg)`,
            color: layer.color,
            fontSize: layer.size + "pt",
        });
        if (layer.kind === "image") {
            el.src = layer.src;
            el.alt = "";
            const treatment=imageTreatment(layer);
            if(treatment.filter)el.style.filter=treatment.filter;
            if(treatment.mask){el.style.maskImage=treatment.mask;el.style.webkitMaskImage=treatment.mask;}
            if(treatment.crop){el.style.height=treatment.height+"%";el.style.objectFit="cover";el.style.objectPosition=treatment.x+"% "+treatment.y+"%";}
        } else if (layer.kind === "ornament") {
            el.style.height=(Number(layer.height)||20)+"%";
            el.append(ornamentElement(doc,layer));
        } else if (layer.kind === "shape") {
            el.style.background = layer.color;
            el.style.height = layer.height + "%";
        } else { el.textContent = layer.text; Object.assign(el.style,{fontFamily:layer.font||d.coverFont||d.font,fontWeight:layer.weight||"normal",letterSpacing:(layer.spacing||0)+"pt",textAlign:layer.align||"center",webkitTextStroke:(layer.outline||0)+"px "+(layer.outlineColor||"#000000"),textShadow:layer.shadow?"0 2px "+layer.shadow+"px #000":"none"}); const gradients={"Chrome":"#f9ffff 0%,#8b9ba8 35%,#f6ffff 48%,#344758 52%,#aabfce 76%,#ffffff 100%","Brushed silver":"#ffffff,#a0a8ad 42%,#e7edf1 50%,#606d77 80%,#dce6ec","Gold":"#fff4b0,#c38a29 40%,#fff0a2 48%,#80501b 55%,#e8c76a","Steel blue":"#e6ffff,#779caf 40%,#e5f7ff 48%,#324d65 54%,#9ec6df"}; const finish=layer.finish; const rgb=(hex,fallback)=>{const v=/^#[0-9a-f]{6}$/i.test(hex||"")?hex:fallback;return [1,3,5].map(i=>parseInt(v.slice(i,i+2),16));};const tint=rgb(layer.chromeTint,"#b4c3d1"),highlight=rgb(layer.chromeHighlight,"#ffffff"),shine=Math.max(0,Math.min(1,(layer.chromeShine??75)/100)),reflection=Math.max(0,Math.min(1,(layer.chromeReflection??80)/100));const mix=(a,b,t)=>"rgb("+a.map((v,i)=>Math.round(v+(b[i]-v)*t)).join(",")+")";if(finish==="Chrome"){const bright=mix(tint,highlight,shine),dark=mix(tint,[12,20,30],reflection),mid=mix(tint,[12,20,30],reflection*.35);gradients.Chrome=bright+" 0%,"+mid+" 35%,"+bright+" 48%,"+dark+" 52%,"+mix(tint,highlight,shine*.25)+" 78%,"+bright+" 100%";} const stops=finish==="Custom gradient"?layer.color+","+(/^#[0-9a-f]{6}$/i.test(layer.gradientColor||"")?layer.gradientColor:"#7896b0"):gradients[finish]; if(stops){el.style.backgroundImage="linear-gradient(180deg,"+stops+")";el.style.backgroundClip="text";el.style.webkitBackgroundClip="text";el.style.webkitTextFillColor="transparent";el.style.printColorAdjust="exact";el.style.webkitPrintColorAdjust="exact";} const effects=[];if(layer.shadow)effects.push("drop-shadow(0 2px "+layer.shadow+"px #000)");if(layer.bevel)effects.push("drop-shadow(0 -"+layer.bevel+"px 0 #ffffff99)","drop-shadow(0 "+layer.bevel+"px 0 #17232c)");if(layer.glow)effects.push("drop-shadow(0 0 "+layer.glow+"px "+layer.color+")");if(effects.length){el.style.textShadow="none";el.style.filter=effects.join(" ");}el.style.transform+=" scale("+((layer.stretchX||100)/100)+","+((layer.stretchY||100)/100)+")"; }
        if(layer.face==="spine"&&layer.kind==="text"){el.style.writingMode="vertical-rl";el.style.whiteSpace="nowrap";el.style.overflowWrap="normal";} (layer.face==="spine"?wrap.querySelector(".spine"):wrap.querySelector(".face."+layer.face))?.append(el);
    }
    if (guides)
        for (const face of doc.querySelectorAll(".face"))
            face.insertAdjacentHTML("beforeend", '<i class="guides"></i>');
    return size;
}

// Each printed panel is a viewport onto the same wrap artwork.
export function proofCover(doc, d, count, angle) {
    const { spine, width, height } = coverSize(d, count);
    const wrap = doc.querySelector(".wrap");
    doc.body.style.perspective = "1800px";
    const book = doc.createElement("div");
    book.className = "bound-proof";
    Object.assign(book.style, {
        width: d.width + "in",
        height: d.height + "in",
        position: "relative",
        margin: ".6in auto",
        transformStyle: "preserve-3d",
        transform: "rotateX(5deg) rotateY(" + angle + "deg)",
    });
    function face(w, transform, offset, paper = false) {
        const panel = doc.createElement("div");
        Object.assign(panel.style, {
            position: "absolute",
            top: 0,
            left: "50%",
            marginLeft: -w / 2 + "in",
            width: w + "in",
            height: d.height + "in",
            overflow: "hidden",
            transform,
            backfaceVisibility: "hidden",
            background: paper ? "repeating-linear-gradient(90deg,#e2ded3 0px,#fbfaf4 2px)" : "white",
        });
        if (!paper) {
            const art = wrap.cloneNode(true);
            art.querySelectorAll(".guides").forEach((el) => el.remove());
            Object.assign(art.style, {
                width: width + "in",
                height: height + "in",
                margin: 0,
                position: "absolute",
                top: -d.bleed + "in",
                left: -offset + "in",
            });
            panel.append(art);
        }
        book.append(panel);
    }
    face(d.width, "translateZ(" + spine / 2 + "in)", d.bleed + d.width + spine);
    face(d.width, "rotateY(180deg) translateZ(" + spine / 2 + "in)", d.bleed);
    face(spine, "rotateY(-90deg) translateZ(" + d.width / 2 + "in)", d.bleed + d.width);
    face(spine, "rotateY(90deg) translateZ(" + d.width / 2 + "in)", 0, true);
    doc.body.replaceChildren(book);
}
