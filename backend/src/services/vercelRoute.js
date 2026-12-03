export function restoreRewrittenApiPath(req){
  const requestUrl=new URL(req.url,'http://vercel.local');
  const route=requestUrl.searchParams.get('__ecard_path');
  if(!route||!/^\/api(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(route))return false;
  requestUrl.searchParams.delete('__ecard_path');
  const query=requestUrl.searchParams.toString();
  req.url=route+(query?'?'+query:'');
  return true;
}
