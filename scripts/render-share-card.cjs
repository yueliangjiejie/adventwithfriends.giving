// Render the editable SVG brand graphic to the PNG used by link previews.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    const png=await page.evaluate(async svg=>{
      const image=new Image();
      const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
      try{
        image.src=url;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=630;
        canvas.getContext('2d').drawImage(image,0,0);
        return canvas.toDataURL('image/png').split(',')[1];
      }finally{URL.revokeObjectURL(url);}
    },fs.readFileSync('public/share-card.svg','utf8'));
    fs.writeFileSync('public/share-card.png',Buffer.from(png,'base64'));
    console.log('Rendered the Advent Friends share card, 1200×630 PNG.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1)});
