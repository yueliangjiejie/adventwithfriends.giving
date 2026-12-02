// Technical icon derivatives of the project-owned cranberry gift artwork.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage();
  const source=fs.readFileSync('docs/art-originals/gifts/cranberry.png').toString('base64');
  const result=await page.evaluate(async source=>{
   const image=new Image();image.src=`data:image/png;base64,${source}`;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
   const data=ctx.getImageData(0,0,image.width,image.height).data;
   let left=image.width,top=image.height,right=0,bottom=0;
   for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){if(data[(y*image.width+x)*4+3]>=32){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}}
   const width=right-left+1,height=bottom-top+1;
   function render(size,padding=.03,background=null){
    let master=document.createElement('canvas');master.width=1024;master.height=1024;let c=master.getContext('2d');
    if(background){c.fillStyle=background;c.fillRect(0,0,1024,1024);}
    const scale=1024*(1-2*padding)/Math.max(width,height),w=width*scale,h=height*scale;
    c.drawImage(image,left,top,width,height,(1024-w)/2,(1024-h)/2,w,h);
    while(master.width>size*2){const half=document.createElement('canvas');half.width=master.width/2;half.height=half.width;const hctx=half.getContext('2d');hctx.imageSmoothingQuality='high';hctx.drawImage(master,0,0,half.width,half.height);master=half;}
    const out=document.createElement('canvas');out.width=size;out.height=size;const o=out.getContext('2d');o.imageSmoothingQuality='high';o.drawImage(master,0,0,size,size);
    return out.toDataURL('image/png').split(',')[1];
   }
   const files={};for(const size of [16,32,48,64,96,192,512])files[`favicon-${size}.png`]=render(size);
   files['apple-touch-icon.png']=render(180,.09,'#052d25');files['icon-maskable-512.png']=render(512,.20,'#052d25');
   return {files,bounds:{left,top,width,height},sourceSize:{width:image.width,height:image.height}};
  },source);
  for(const[name,data]of Object.entries(result.files))fs.writeFileSync(`public/${name}`,Buffer.from(data,'base64'));
  fs.copyFileSync('public/favicon-96.png','public/favicon.png');
  const embedded=fs.readFileSync('public/favicon-192.png').toString('base64');
  fs.writeFileSync('public/favicon.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><title>Advent Friends red gift with gold ribbon</title><image width="192" height="192" href="data:image/png;base64,${embedded}"/></svg>\n`);
  const sizes=[16,32,48],images=sizes.map(size=>fs.readFileSync(`public/favicon-${size}.png`));
  const header=Buffer.alloc(6+16*sizes.length);header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4);let offset=header.length;
  sizes.forEach((size,i)=>{const p=6+i*16;header[p]=size;header[p+1]=size;header.writeUInt16LE(1,p+4);header.writeUInt16LE(32,p+6);header.writeUInt32LE(images[i].length,p+8);header.writeUInt32LE(offset,p+12);offset+=images[i].length;});
  fs.writeFileSync('public/favicon.ico',Buffer.concat([header,...images]));
  fs.mkdirSync('docs',{recursive:true});fs.writeFileSync('docs/icon-generation.json',JSON.stringify({source:'docs/art-originals/gifts/cranberry.png',version:'20261203-gift1',...result,files:Object.keys(result.files)},null,2)+'\n');
  console.log('Generated consistent gift favicon SVG container, PNG sizes, 3-size ICO, Apple icon and maskable icon.',result.bounds);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
