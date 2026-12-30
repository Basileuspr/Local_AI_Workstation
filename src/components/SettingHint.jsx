import {placePopover, trackPopover} from '../panePopover';
import {dialogPane} from '../paneDialog';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {settingHint} from '../settingHints';
import './SettingHint.css';

export default function SettingHint({setting,model,text}) {
  const message=text||settingHint(setting,model),id=useId();
  const trigger=useRef(null),bubble=useRef(null),timer=useRef(null);
  const [open,setOpen]=useState(false),[container,setContainer]=useState(null);
  const hide=()=>{clearTimeout(timer.current);setOpen(false);};
  const show=()=>{clearTimeout(timer.current);setContainer(trigger.current?.closest('dialog')||dialogPane(trigger.current)?.querySelector('.pane-content')||document.body);setOpen(true);};
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useLayoutEffect(()=>{
    if(!open||!bubble.current)return;
    const tip=bubble.current;
    tip.showPopover?.();
    const position=()=>placePopover(trigger.current,tip,{align:'left',gap:8});
    position();
    const stopTracking=trackPopover(trigger.current,position);
    const key=event=>{
      if(event.key!=='Escape')return;
      if(dialogPane(event.target)===dialogPane(trigger.current)){event.preventDefault();event.stopPropagation();}
      hide();
    };
    const outside=event=>{if(!tip.contains(event.target)&&!trigger.current.contains(event.target))hide();};
    document.addEventListener('keydown',key,true);document.addEventListener('pointerdown',outside,true);
    return()=>{tip.hidePopover?.();stopTracking();document.removeEventListener('keydown',key,true);document.removeEventListener('pointerdown',outside,true);};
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
