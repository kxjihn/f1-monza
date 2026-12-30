import {build} from 'esbuild';import fs from 'fs';
const entry=process.argv[2]||'src/main.js',out=process.argv[3]||'dist/index.html';
const r=await build({entryPoints:[entry],bundle:true,format:'iife',minify:!process.argv.includes('--dev'),write:false,loader:{'.json':'json','.css':'text','.woff2':'dataurl','.glsl':'text'},target:'es2022',legalComments:'none'});
const js=r.outputFiles[0].text.replace(/<\/script/g,'<\\/script');
const html=fs.readFileSync('src/index.html','utf8').replace('/*APP*/',()=>js);
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync(out,html);console.log(out,(html.length/1e6).toFixed(2)+'MB');
