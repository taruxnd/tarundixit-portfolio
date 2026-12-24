"use client";
import dynamic from 'next/dynamic';
import {useEffect,useRef,useState} from 'react';
import CourtGarden from './CourtGarden';
import './basketball-footer.css';
import FooterNote from './FooterNote';
import {geist} from '@/lib/heroFonts';
import {useNear} from '@/lib/useNear';
const GardenBee=dynamic(()=>import("@/components/hero-bee/HeroBee"),{ssr:false});
const TreeHouseScene=dynamic(()=>import('./TreeHouseScene'),{ssr:false});
const BasketballGame=dynamic(()=>import('./BasketballGame'),{ssr:false});
export default function BasketballFooter(){
  const stage=useRef<HTMLDivElement>(null);
  const [ballSize,setBallSize]=useState(44);
  // Four canvases' worth of setup: leave it until the visitor is a screen away,
  // then add them one at a time so scrolling never waits for all of them.
  const near=useNear(stage);
  const [ready,setReady]=useState(0);
  useEffect(()=>{
    if(!near||ready>3)return;
    const timer=setTimeout(()=>setReady(ready+1),ready?90:0);
    return()=>clearTimeout(timer);
  },[near,ready]);
  useEffect(()=>{
    const element=stage.current;
    if(!element)return;
    const update=()=>{
      const width=element.clientWidth;
      setBallSize(width<768?44:64);
    };
    update();
    const observer=new ResizeObserver(update);
    observer.observe(element);
    return()=>observer.disconnect();
  },[]);
  return <footer id="contact" className={`basketball-footer ${geist.variable}`}>
    <div className="basketball-stage" ref={stage}>
      <FooterNote/>
      {ready>0&&<TreeHouseScene/>}
      <div className="basketball-garden">{ready>1&&<CourtGarden/>}</div>
      <div className="basketball-garden-bee">{ready>3&&<GardenBee placement="footer" />}</div>
      <div className="basketball-court">{ready>2&&<BasketballGame ballCount={2} ballSize={ballSize} courtColor="transparent" throwPower={1} />}</div>
    </div>
  </footer>;
}
