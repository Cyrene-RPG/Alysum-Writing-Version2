export function signatureOrder(count,size){
 if(!Number.isInteger(size)||size<4||size%4)throw Error("Invalid signature size");
 const sides=[];
 for(let start=0;start<count;start+=size){
 const n=Math.ceil(Math.min(size,count-start)/4)*4;
 for(let i=0;i<n/4;i++){sides.push([start+n-1-2*i,start+2*i],[start+2*i+1,start+n-2-2*i]);}
 }return sides.map(pair=>pair.map(i=>i<count?i:null));
}
export async function printSignatures(source,d){
 const paper={Letter:[11,8.5],A4:[11.693,8.268],Legal:[14,8.5],Tabloid:[17,11],A3:[16.535,11.693]}[d.sheet];
 if(!paper||2*d.width>paper[0]-.25||d.height>paper[1]-.25)throw Error("Choose larger paper or a smaller trim. Two pages must fit at actual size with printer margins.");
 const pages=[...source.querySelectorAll(".page")];
 if(!pages.length)throw Error("No interior pages to impose.");
 const frame=document.createElement("iframe");frame.style.cssText="position:fixed;left:-20000px;top:0;width:1200px;height:900px";document.body.append(frame);
 try{
 const doc=frame.contentDocument;doc.open();doc.write("<!doctype html><html><head></head><body></body></html>");doc.close();
 const style=doc.createElement("style");style.textContent=[...source.querySelectorAll("style")].map(s=>s.textContent).join("\n")+ `\n@page{size:${paper[0]}in ${paper[1]}in;margin:0}html,body{margin:0!important;background:white!important;zoom:1!important}.sheet{width:${paper[0]}in;height:${paper[1]}in;display:flex;align-items:center;justify-content:center;break-after:page;break-inside:avoid}.sheet:last-child{break-after:auto}.sheet .page{flex:none;margin:0!important;break-after:auto!important;box-shadow:none!important}.blank{width:${d.width}in;height:${d.height}in;flex:none}`;doc.head.append(style);
 for(const pair of signatureOrder(pages.length,Number(d.signaturePages))){const sheet=doc.createElement("section");sheet.className="sheet";for(const i of pair){if(i===null){const blank=doc.createElement("div");blank.className="blank";sheet.append(blank);}else{const p=doc.importNode(pages[i],true);p.style.paddingLeft=(i%2?d.outside:d.inside)+"in";p.style.paddingRight=(i%2?d.inside:d.outside)+"in";sheet.append(p);}}doc.body.append(sheet);}
 await doc.fonts.ready;await Promise.all([...doc.images].map(i=>i.decode()));frame.contentWindow.addEventListener("afterprint",()=>frame.remove(),{once:true});frame.contentWindow.focus();frame.contentWindow.print();
 }catch(e){frame.remove();throw e;}
}
