import {createExam,examScope} from './core.js';
export function api({read,write,roster,initialHash,setupHash,activate}) {
  const run=createExam({read,write,roster,initialHash,setupHash,activate});
  return async function(req,res) {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options','nosniff');
    function send(status,data) { res.statusCode=status;res.end(JSON.stringify(data)); }
    try {
      if(req.method==='GET') {
        // The public lecture page only needs the open / closed flag.
        res.setHeader('Access-Control-Allow-Origin','https://davidkuodcam-crypto.github.io');
        const c=await read('admin');
        return send(200,{ready:true,questions:examScope(c?.data??{}).pool,enabled:!!c?.data.enabled});
      }
      if(req.method!=='POST')return send(405,{detail:'請使用考試主頁。'});
      if(req.headers['x-exam']!=='1'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send(403,{detail:'請從考試入口操作。'});
      if(Number(req.headers['content-length'])>8192)return send(413,{detail:'欄位過長。'});
      let form=req.body;
      if(!form || typeof form==='string' || Buffer.isBuffer(form)){
        try{
          if(!form){let s='';req.setEncoding('utf8');for await(const chunk of req){s+=chunk;if(s.length>8192)return send(413,{detail:'欄位過長。'});}form=s;}
          form=JSON.parse(String(form));
        }catch{return send(400,{detail:'無效格式。'});}
      }
      const cookie=(req.headers.cookie||'').match(/(?:^|;\s*)it115=([a-z0-9.]+)/)?.[1]||'';
      const result=await run(form,cookie);
      if(result.cookie!==undefined){
        res.setHeader('Set-Cookie','it115='+result.cookie+'; Max-Age='+(result.cookie?21600:0)+'; Path=/api; HttpOnly; Secure; SameSite=Strict');
      }
      return send(200,result.body);
    } catch(err){
      if(Number.isInteger(err.status)&&[400,401,403,404,409,423,429].includes(err.status)&&err.name==='Error')return send(err.status,{detail:err.message});
      console.error('Exam storage temporarily unavailable',err.name);
      return send(503,{detail:'考試資料暫時無法讀寫，請保留此頁並稍後再試。'});
    }
  };
}
