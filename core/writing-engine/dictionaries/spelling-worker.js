import Typo from './vendor/typo.js';
import {scanSpelling} from './custom-dictionary.js';
let engine;
async function getEngine(){
 if(!engine)engine=(async()=>{const files=await Promise.all(['en_US.aff','en_US.dic'].map(async name=>{const res=await fetch(new URL('./vendor/'+name,import.meta.url));if(!res.ok)throw Error('English dictionary unavailable');return res.text();}));return new Typo('en_US',...files);})().catch(error=>{engine=null;throw error;});
 return engine;
}
self.onmessage=async({data})=>{
 try{const checker=await getEngine();const result=scanSpelling(data.text,data.custom,checker);self.postMessage({id:data.id,...result});}
 catch{self.postMessage({id:data.id,error:'Could not load the local spelling dictionary. Please retry.'});}
};
