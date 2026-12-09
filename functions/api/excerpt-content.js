import {handleExcerptContent} from '../../core/server/http-handlers/excerpt-content.mjs';
export const onRequest=({request,env})=>handleExcerptContent(request,env,{ip:request.cf?request.headers.get('cf-connecting-ip'):null});
