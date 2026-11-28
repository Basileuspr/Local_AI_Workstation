import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {settingHint} from '../settingHints';
import './SettingHint.css';

export default function SettingHint({setting,model,text}) {
  const message=text||settingHint(setting,model),id=useId();
  const trigger=useRef(null),bubble=useRef(null),timer=useRef(null);
  const [open,setOpen]=useState(false),[container,setContainer]=useState(null);
  const hide=()=>{clearTimeout(timer.current);setOpen(false);};
  const show=()=>{clearTimeout(timer.current);setContainer(trigger.current?.closest('dialog')||document.body);setOpen(true);};
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useLayoutEffect(()=>{
    if(!open||!bubble.current)return;
    const tip=bubble.current;
    tip.showPopover?.();
    const position=()=>{
      const viewportWidth=document.documentElement.clientWidth;
      tip.style.maxWidth=`${Math.max(0,viewportWidth-16)}px`;
      const anchor=trigger.current.getBoundingClientRect(),box=tip.getBoundingClientRect();
      tip.style.left=`${Math.max(8,Math.min(viewportWidth-box.width-8,anchor.left))}px`;
      tip.style.top=`${Math.max(8,Math.min(innerHeight-box.height-8,anchor.bottom+box.height+16<innerHeight?anchor.bottom+8:anchor.top-box.height-8))}px`;
    };
    position();window.addEventListener('resize',position);window.addEventListener('scroll',position,true);
    const key=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();hide();}};
    const outside=event=>{if(!tip.contains(event.target)&&!trigger.current.contains(event.target))hide();};
    document.addEventListener('keydown',key,true);document.addEventListener('pointerdown',outside,true);
    return()=>{tip.hidePopover?.();window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);document.removeEventListener('keydown',key,true);document.removeEventListener('pointerdown',outside,true);};
  },[open,container]);
  if(!message)return null;
  const leave=()=>{clearTimeout(timer.current);if(document.activeElement!==trigger.current)timer.current=setTimeout(()=>setOpen(false),180);};
  return <><button ref={trigger} type="button" className="setting-hint-button" aria-label={`About ${setting}`} aria-describedby={open?id:undefined}
    onFocus={show} onBlur={hide} onClick={event=>{event.preventDefault();show();}}
    onMouseEnter={()=>{clearTimeout(timer.current);timer.current=setTimeout(show,350);}} onMouseLeave={leave}>ⓘ</button>
    {open&&container&&createPortal(<span ref={bubble} popover="manual" role="tooltip" id={id} className="setting-hint-bubble"
      onMouseEnter={()=>clearTimeout(timer.current)} onMouseLeave={leave}>{message}</span>,container)}
  </>;
}
