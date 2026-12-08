// Public-domain museum artwork only; no AI, keys or paid stock service.
const root="https://api.artic.edu/api/v1/artworks";
export function museumImage(id,width=400){
    if(typeof id!=="string"||!/^[0-9a-f-]{36}$/i.test(id))return "";
    return "https://www.artic.edu/iiif/2/"+id+"/full/"+width+",/0/default.jpg";
}
export function eligibleArtwork(row){
    return row?.is_public_domain===true && Number.isSafeInteger(row.id) && !!museumImage(row.image_id);
}
export async function searchMuseumArt(query,page=1,signal){
    const params=new URLSearchParams({q:String(query).trim().slice(0,120),page:String(page),limit:"24",fields:"id,title,artist_display,date_display,image_id,is_public_domain", "query[term][is_public_domain]":"true"});
    const res=await fetch(root+"/search?"+params,{signal,credentials:"omit"});
    if(!res.ok)throw new Error("Museum search unavailable ("+res.status+").");
    const json=await res.json();
    return {items:(json.data||[]).filter(eligibleArtwork),more:page<Math.min(100,json.pagination?.total_pages||1)};
}
export async function downloadMuseumArt(row,signal){
    if(!eligibleArtwork(row))throw new Error("Only verified public-domain images can be imported.");
    const res=await fetch(root+"/"+row.id+"?fields=id,title,artist_display,date_display,image_id,is_public_domain",{credentials:"omit",signal});
    if(!res.ok)throw new Error("Could not verify artwork rights.");
    const item=(await res.json()).data;
    if(!eligibleArtwork(item)||item.image_id!==row.image_id)throw new Error("Artwork is no longer verified as public domain.");
    const image=await fetch(museumImage(item.image_id,3000),{credentials:"omit",signal});
    if(!image.ok)throw new Error("Museum image download unavailable.");
    const blob=await image.blob();
    if(blob.type!=="image/jpeg"||blob.size>20*1024*1024)throw new Error("Unsupported or oversized museum image.");
    return {file:new File([blob],"museum-"+item.id+".jpg",{type:"image/jpeg"}),credit:{title:item.title||"",artist:item.artist_display||"",date:item.date_display||"",source:"Art Institute of Chicago",rights:"Public domain / CC0",url:"https://www.artic.edu/artworks/"+item.id}};
}
export function imageTreatment(layer){
    const n=(key,min,max,fallback)=>typeof layer[key]==="number"&&Number.isFinite(layer[key])?Math.min(max,Math.max(min,layer[key])):fallback;
    const filters=[];
    for(const [key,fn,min,max,base] of [["imageBrightness","brightness",20,200,100],["imageContrast","contrast",20,200,100],["imageSaturation","saturate",0,200,100],["imageSepia","sepia",0,100,0]]){
        const v=n(key,min,max,base);if(v!==base)filters.push(fn+"("+v+"%)");
    }
    const masks={"Soft edges":"radial-gradient(ellipse,black 40%,transparent 76%)","Fade bottom":"linear-gradient(black 45%,transparent)","Fade top":"linear-gradient(transparent,black 55%)"};
    return {filter:filters.join(" "),mask:masks[layer.imageMask]||"",crop:layer.imageCrop===true,height:n("imageHeight",1,150,60),x:n("imageCropX",0,100,50),y:n("imageCropY",0,100,50)};
}
