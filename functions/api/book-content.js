import {handlePublicReading} from '../../core/server/http-handlers/public-reading.mjs';
export const onRequest=({request,env})=>handlePublicReading(request,env,{ip:request.cf?request.headers.get('cf-connecting-ip'):null});
