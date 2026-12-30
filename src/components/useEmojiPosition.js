import {useEffect,useRef,useState} from 'react';
import {clampEmojiPosition} from '../emojiPosition';

export default function useEmojiPosition(key,element,active) {
  const [position,setPosition]=useState(()=>{try{const value=JSON.parse(localStorage.getItem(key));return Number.isFinite(value?.x)&&Number.isFinite(value?.y)?value:null;}catch{return null;}});
  const current=useRef(position),drag=useRef(null),moved=useRef(false);
  const container=()=>element.current?.closest('.pane-dialog-layer, .split-chat .pane-frame');
  function localBox() {
    const rect=element.current?.getBoundingClientRect(), pane=container()?.getBoundingClientRect();
    if(!rect || !pane)return rect;
    return {left:rect.left-pane.left,top:rect.top-pane.top,width:rect.width,height:rect.height};
  }
  function place(value,save=false) {
    const box=localBox();if(!box?.width||!box.height)return;
    const pane=container();
    const next=clampEmojiPosition(value||{x:box.left,y:box.top},box.width,box.height,pane?.clientWidth??document.documentElement.clientWidth,pane?.clientHeight??innerHeight);
    current.current=next;setPosition(next);
    if(save)try{localStorage.setItem(key,JSON.stringify(next));}catch{/* Layout stays usable without storage. */}
  }
  const reposition=()=>place(current.current);
  function finish(){if(drag.current&&moved.current)place(current.current,true);drag.current=null;}
  useEffect(()=>{
    if(!active)return;
    const frame=requestAnimationFrame(reposition);
    window.addEventListener('resize',reposition);
    window.addEventListener('pointerup',finish,true);window.addEventListener('pointercancel',finish,true);
    const observer=new ResizeObserver(reposition);if(element.current)observer.observe(element.current);
    if(container())observer.observe(container());
    return()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',reposition);window.removeEventListener('pointerup',finish,true);window.removeEventListener('pointercancel',finish,true);observer.disconnect();};
  },[active]);
  const handlers={
    onPointerDown(event){
      if(event.button!==0)return;
      event.preventDefault();const box=localBox();
      moved.current=false;drag.current={x:event.clientX,y:event.clientY,left:box.left,top:box.top};
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event){
      const start=drag.current;if(!start)return;
      const x=event.clientX-start.x,y=event.clientY-start.y;
      if(Math.abs(x)+Math.abs(y)>4)moved.current=true;
      if(moved.current)place({x:start.left+x,y:start.top+y});
    },
    onPointerUp:finish,
    onPointerCancel:finish,
    onLostPointerCapture:finish,
    onKeyDown(event){
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
      if(!delta)return;
      event.preventDefault();event.stopPropagation();const box=localBox(),step=event.shiftKey?5:20;
      place({x:box.left+delta[0]*step,y:box.top+delta[1]*step},true);
    },
  };
  return {handlers,reposition,consumeDrag(){const result=moved.current;moved.current=false;return result;},
    style:position?{left:position.x,top:position.y,right:'auto',bottom:'auto',margin:0}:undefined};
}
