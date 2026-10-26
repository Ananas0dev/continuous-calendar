const fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'..','تقويم أسبوعي.html');
let html=fs.readFileSync(file,'utf8');
function put(name,content,before){const start='<!-- '+name+' start -->',end='<!-- '+name+' end -->';const a=html.indexOf(start),b=html.indexOf(end);const block=start+'\n'+content+'\n'+end;if(a>=0)html=html.slice(0,a)+block+html.slice(b+end.length);else{const pos=before==='</body>'?html.lastIndexOf(before):html.indexOf(before);if(pos<0)throw Error(before);html=html.slice(0,pos)+block+'\n'+html.slice(pos);}}
put('needs styles','<style>'+fs.readFileSync(path.join(__dirname,'style.css'),'utf8')+'</style>','</head>');
put('needs markup',fs.readFileSync(path.join(__dirname,'markup.html'),'utf8'),'    <!-- Side Navigation Dock -->');
put('needs script','<script>'+fs.readFileSync(path.join(__dirname,'client.js'),'utf8')+'\nNeeds.init();</script>','</body>');
fs.writeFileSync(file,html,'utf8');
