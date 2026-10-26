const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const esbuild = require(path.join(root,'scratch/node_modules/esbuild'));
esbuild.build({entryPoints:[path.join(__dirname,'explorer.js')],bundle:true,minify:true,format:'iife',target:'es2020',loader:{'.jpg':'dataurl'},nodePaths:[path.join(root,'scratch/node_modules')],write:false,legalComments:'inline'}).then(result=>{
 const file=path.join(root,'تقويم أسبوعي.html');
 let html=fs.readFileSync(file,'utf8');
 const script='<script type="application/x-calendar-space" id="space-engine-bundle">'+result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>';
 if(html.includes('id="space-engine-bundle"'))html=html.replace(/<script type="application\/x-calendar-space" id="space-engine-bundle">[\s\S]*?<\/script>/,()=>script);
 else { const end=html.lastIndexOf('</body>'); if(end<0)throw new Error('Missing body'); html=html.slice(0,end)+script+'\n'+html.slice(end); }
 fs.writeFileSync(file,html,'utf8');console.log('Embedded offline 3D engine:',result.outputFiles[0].text.length,'bytes');
}).catch(e=>{console.error(e);process.exit(1);});
