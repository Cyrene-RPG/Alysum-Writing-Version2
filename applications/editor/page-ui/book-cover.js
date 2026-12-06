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
        *{box-sizing:border-box}body{margin:0;background:#dad7d1}
        .wrap{position:relative;overflow:hidden;width:${size.width}in;height:${size.height}in;margin:12px auto;background:${!d.jacket && d.frontArtwork && d.matchingColor ? d.matchingColor : d.gradient ? "linear-gradient(135deg," + d.coverColor + "," + d.endColor + ")" : d.coverColor};color:${d.ink};font-family:"${String(d.coverFont||d.font).replace(/[^a-zA-Z0-9 _-]/g,"")}",serif;isolation:isolate}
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
        @media print{body{zoom:1!important;background:white}.wrap{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}.guides{display:none}}
    `;
    doc.body.innerHTML = `<article class="wrap"><div class="face back"><p class="blurb">${esc(d.blurb)}</p></div><div class="spine"><span>${esc(d.spineLabel)}</span></div><div class="face front"><h1 class="title">${esc(d.title)}</h1><p class="byline">${esc(d.author)}</p></div></article>`;
    const wrap = doc.querySelector(".wrap");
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
        const el = doc.createElement(layer.kind === "image" ? "img" : "div");
        el.className = "layer";
        el.dataset.layerIndex = index;
        el.style.touchAction = "none";
        el.style.cursor = "move";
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
