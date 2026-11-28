// One mask raster is used for the editor overlay, inpainting and final compositing.
export function renderMask(width, height, selection) {
  const options = Array.isArray(selection) ? {strokes: selection} : (selection || {});
  const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.fillStyle = 'black'; ctx.fillRect(0, 0, width, height);
  if (options.baseMask) {
    ctx.drawImage(options.baseMask, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height);
    for (let i=0; i<data.data.length; i+=4) {
      const value = data.data[i] >= 128 ? 255 : 0;
      data.data[i]=data.data[i+1]=data.data[i+2]=value; data.data[i+3]=255;
    }
    ctx.putImageData(data, 0, 0);
  }
  ctx.lineCap='round'; ctx.lineJoin='round';
  for (const stroke of options.strokes || []) {
    ctx.fillStyle=ctx.strokeStyle=stroke.mode==='erase'?'black':'white';
    ctx.lineWidth=stroke.radius*2*Math.min(width,height);
    ctx.beginPath();
    stroke.points.forEach((p,i)=>i?ctx.lineTo(p.x*width,p.y*height):ctx.moveTo(p.x*width,p.y*height));ctx.stroke();
    for (const p of [stroke.points[0],stroke.points.at(-1)].filter(Boolean)) {
      ctx.beginPath();ctx.arc(p.x*width,p.y*height,ctx.lineWidth/2,0,Math.PI*2);ctx.fill();
    }
  }
  if (options.inverted) {
    const data=ctx.getImageData(0,0,width,height);
    for(let i=0;i<data.data.length;i+=4)data.data[i]=data.data[i+1]=data.data[i+2]=255-data.data[i];
    ctx.putImageData(data,0,0);
  }
  const feather=Number(options.feather)||0;
  if (feather>0) {
    const radius=Math.min(.02,feather)*Math.min(width,height), pad=Math.ceil(radius*3);
    const extended=new OffscreenCanvas(width+pad*2,height+pad*2), edge=extended.getContext('2d');
    const columns=[[0,1,0,pad],[0,width,pad,width],[width-1,1,pad+width,pad]];
    const rows=[[0,1,0,pad],[0,height,pad,height],[height-1,1,pad+height,pad]];
    for(const [sx,sw,dx,dw] of columns)for(const [sy,sh,dy,dh] of rows)edge.drawImage(canvas,sx,sy,sw,sh,dx,dy,dw,dh);
    const softened=new OffscreenCanvas(width,height), soft=softened.getContext('2d');
    soft.fillStyle='black';soft.fillRect(0,0,width,height);
    soft.filter=`blur(${radius}px)`;
    soft.drawImage(extended,-pad,-pad);
    return softened;
  }
  return canvas;
}

export function paintMask(canvas, selection, background='black', foreground='white') {
  const mask=renderMask(canvas.width,canvas.height,selection), ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if (background==='black' && foreground==='white') {ctx.drawImage(mask,0,0);return;}
  const data=mask.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
  for(let i=0;i<data.data.length;i+=4){data.data[i+3]=data.data[i];data.data[i]=data.data[i+1]=data.data[i+2]=255;}
  mask.getContext('2d').putImageData(data,0,0);
  const tint=mask.getContext('2d');tint.globalCompositeOperation='source-in';
  tint.fillStyle=foreground;tint.fillRect(0,0,mask.width,mask.height);
  if(background){ctx.fillStyle=background;ctx.fillRect(0,0,canvas.width,canvas.height);}
  ctx.drawImage(mask,0,0);
}

export async function prepareAutomaticMaskInput(blob) {
  const image=await createImageBitmap(blob), canvas=new OffscreenCanvas(320,320), ctx=canvas.getContext('2d');
  try {
    ctx.fillStyle='white';ctx.fillRect(0,0,320,320);
    ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,320,320);
    return new File([await canvas.convertToBlob({type:'image/png'})], 'mask-input.png', {type:'image/png'});
  } finally {image.close();}
}

export async function decodeAutomaticMask(blob) {
  const image=await createImageBitmap(blob);
  try {
    if(image.width!==320||image.height!==320)throw new Error('The automatic mask has unexpected dimensions.');
    const canvas=new OffscreenCanvas(320,320);canvas.getContext('2d').drawImage(image,0,0);return canvas;
  } finally {image.close();}
}
