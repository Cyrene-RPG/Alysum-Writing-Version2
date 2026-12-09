export function signatureOrder(count,size){
 if(!Number.isInteger(size)||size<4||size%4)throw Error("Invalid signature size");
 const sides=[];
 for(let start=0;start<count;start+=size){
 const n=Math.ceil(Math.min(size,count-start)/4)*4;
 for(let i=0;i<n/4;i++){sides.push([start+n-1-2*i,start+2*i],[start+2*i+1,start+n-2-2*i]);}
 }return sides.map(pair=>pair.map(i=>i<count?i:null));
}
// Keep complete front/back sheet pairs. Page subsets are reimposed; whole-signature subsets retain original pairing.
export function selectedSignatureOrder(count,size,{pageIndices,signatureIndices}={}){
 if(pageIndices!=null&&signatureIndices!=null)throw Error("Choose pages or whole signatures, not both.");
 const valid=(indices,length)=>{const a=[...new Set(indices)];if(a.some(i=>!Number.isInteger(i)||i<0||i>=length))throw Error("Invalid print selection");return a.sort((a,b)=>a-b);};
 const pages=pageIndices==null?Array.from({length:count},(_,i)=>i):valid(pageIndices,count);
 const sides=signatureOrder(pages.length,size);
 const signatures=signatureIndices==null?null:new Set(valid(signatureIndices,Math.ceil(count/size)));
 return sides.flatMap((pair,j)=>signatures&&!signatures.has(Math.floor(j/(size/2)))?[]:[pair.map(i=>i===null?null:{index:pages[i],position:i})]);
}
export async function printSignatures(source,d,selection={}){
 const paper={Letter:[11,8.5],A4:[11.693,8.268],Legal:[14,8.5],Tabloid:[17,11],A3:[16.535,11.693]}[d.sheet];
 if(!paper||2*d.width>paper[0]-.25||d.height>paper[1]-.25)throw Error("Choose larger paper or a smaller trim. Two pages must fit at actual size with printer margins.");
 const pages=[...source.querySelectorAll(".page")];
 if(!pages.length)throw Error("No interior pages to impose.");
 const sides=selectedSignatureOrder(pages.length,Number(d.signaturePages),selection);
 if(!sides.length)throw Error("Select at least one page or signature.");
 const frame=document.createElement("iframe");frame.title="Folded signature print copy";frame.style.cssText="position:fixed;left:-20000px;top:0;width:1200px;height:900px";document.body.append(frame);
 try{
 const doc=frame.contentDocument;doc.open();doc.write("<!doctype html><html><head></head><body></body></html>");doc.close();
 doc.title=source.title+" — folded signatures";
 if(source.documentElement.lang)doc.documentElement.lang=source.documentElement.lang;
 const style=doc.createElement("style");style.textContent=[...source.querySelectorAll("style:not([data-preview-appearance])")].map(s=>s.textContent).join("\n")+ `\n@page{size:${paper[0]}in ${paper[1]}in;margin:0}html,body{margin:0!important;background:white!important;zoom:1!important}.sheet{width:${paper[0]}in;height:${paper[1]}in;display:flex;align-items:center;justify-content:center;break-after:page;break-inside:avoid}.sheet:last-child{break-after:auto}.sheet .page{flex:none;margin:0!important;break-after:auto!important;box-shadow:none!important}.blank{width:${d.width}in;height:${d.height}in;flex:none}`;doc.head.append(style);
 for(const pair of sides){
 const sheet=doc.createElement("section");sheet.className="sheet";
 for(const entry of pair){
 if(entry===null){const blank=doc.createElement("div");blank.className="blank";sheet.append(blank);continue;}
 const {index,position}=entry,p=doc.importNode(pages[index],true),even=position%2!==0;
 p.style.paddingLeft=(even?d.outside:d.inside)+"in";p.style.paddingRight=(even?d.inside:d.outside)+"in";
 for(const [key,cls] of [["runningAlign","running"],["folioAlign","folio"]]){
 const align=d[key],el=p.querySelector("."+cls);
 if(!el||!["left","right","inside","outside"].includes(align))continue;
 el.style.left=(even?d.outside:d.inside)+"in";el.style.right=(even?d.inside:d.outside)+"in";
 el.style.textAlign=align==="outside"?(even?"left":"right"):align==="inside"?(even?"right":"left"):align;
 }
 sheet.append(p);
 }doc.body.append(sheet);}
 await doc.fonts.ready;await Promise.all([...doc.images].map(i=>i.decode()));frame.contentWindow.addEventListener("afterprint",()=>frame.remove(),{once:true});frame.contentWindow.focus();frame.contentWindow.print();
 setTimeout(()=>frame.remove(),600000);
 }catch(e){frame.remove();throw e;}
}
