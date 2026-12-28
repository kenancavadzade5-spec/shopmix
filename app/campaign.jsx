'use client'

import {useRef,useState} from 'react'
import Image from 'next/image'
import {ArrowLeft,ArrowRight,ArrowUpRight,X,BookOpen,Clock3} from 'lucide-react'

const stories=[
  {image:'pace',section:'Style',first:'Find your',last:'stride.',alt:'Ivory running shoe suspended against vivid orange',
    title:'One pair, three rhythms',body:'Start with a pale sneaker and let the rest follow the day. A cropped trouser keeps the shoe in view on the morning commute. For lunch, add a lightweight overshirt. At dusk, repeat one bright detail from the shoe in a bag or a cap.'},
  {image:'ritual',section:'Kitchen',first:'A slower',last:'morning.',alt:'Olive espresso machine in morning sunlight',
    title:'A corner for coffee',body:'Give the morning ritual a small, permanent home. Keep the machine beside a low stack of cups, leave enough room for the portafilter and collect the loose tools on a shallow tray. Warm stone and brushed metal catch the early light.'},
  {image:'wave',section:'Sound',first:'Set the',last:'tone.',alt:'Over-ear headphones against a cool blue backdrop',
    title:'Space to listen',body:'Build a listening spot around a comfortable seat, a lamp and one album. Give the headphones a dedicated place within reach. A soft rug and a curtain take the hard edges off the room when you switch to speakers.'}
]

const departments=[
  ['Style','fbecd737cf7a8d96',0],['Sound','7e6e989d3caf3475',2],['Beauty','7e14fdfbd3937788',3],
  ['Kitchen','b21959f78b116162',1],['Tech','a1546012b272234d',4],['Living','a68e34acda604d14',5]
]
const readings=[...stories,
  {title:'A quieter shelf',body:'Group daily essentials in order of use. A shallow tray keeps small bottles together, while a single hand towel adds texture to glass and ceramic.'},
  {title:'Less on the desk',body:'Route cables along the back edge, keep one charging spot and reserve the middle of the desk for the work in front of you. Take a minute at the end of the day to reset it.'},
  {title:'A study in texture',body:'Build a soft palette with three textures. Start with crisp cotton, add washed linen and finish with a heavier knit. Keep the tones close so the weave does the work.'},
  {image:'frame',title:'A camera for the everyday',body:'A camera you carry beats one that stays on a shelf. Start with the grip and the weight. Check that you can change settings with one hand and see the screen in daylight. For city walks, a small fixed lens lets you stay light.'}
]


const issues=[
  [6,'Creative tech','A fresh point','of view.','frame','A compact camera for the moments between destinations.'],
  [2,'Personal audio','Make room','for sound.','wave','Find a little quiet in the middle of the day.'],
  [1,'Kitchen notes','Start with','a slow pour.','ritual','Build a better coffee corner at home.'],
  [0,'Street style','Go at your','own pace.','pace','One pair of sneakers, three ways to wear them.']
]
export function StoryDialog({story,close}){
  const item=readings[story]
  const photo=departments.find(d=>d[2]===story)
  return <dialog className="readSheet" ref={node=>{if(node&&!node.open)node.showModal()}} onClose={close}>
    <button className="round" aria-label="Close story" onClick={e=>e.currentTarget.closest('dialog').close()}><X/></button>
    <Image src={item.image?'/editorial/'+item.image+'.png':'/'+photo[1]+'.png'} alt="" width={720} height={480}/>
    <div><span className="eyebrow"><BookOpen/> {photo?.[0]||'Photography'}　/　Guide</span>
      <h2>{item.title}</h2><p>{item.body}</p>
      <a href="/shipping">US delivery information <ArrowUpRight/></a>
    </div>
  </dialog>
}

export function PreviewDepartments({onRead}){
  return <div className="departments">{departments.map(([label,image,id])=>
    <button key={label} onClick={()=>onRead(id)}>
      <Image src={'/'+image+'.png'} alt="" width={280} height={280} sizes="130px"/>
      <span>{label}<ArrowUpRight/></span>
    </button>)}</div>
}

export function Campaign({onRead}){
  const [index,setIndex]=useState(0)
  const start=useRef()
  const [id,category,first,last,img,description]=issues[index]
  const step=n=>setIndex(i=>(i+n+issues.length)%issues.length)
  return <div className="mosaic">
    <section className={'lead '+img} aria-roledescription="carousel" aria-label="Featured guides"
      onKeyDown={e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}}
      onTouchStart={e=>{start.current=e.touches[0]}}
      onTouchEnd={e=>{
        if(!start.current)return
        const end=e.changedTouches[0],dx=end.clientX-start.current.clientX
        if(Math.abs(dx)>Math.max(50,Math.abs(end.clientY-start.current.clientY)))step(dx<0?1:-1)
        start.current=null
      }}>
      <Image key={img} src={'/editorial/'+img+'.png'} width={900} height={600} sizes="(max-width:760px) 65vw, 45vw" alt={category} preload/>
      <div className="leadCopy" key={id} aria-live="polite">
        <span className="flag">{category}</span>
        <h1>{first}<br/>{last}</h1><p>{description}</p>
        <button onClick={()=>onRead(id)}>Read the guide <ArrowRight/></button>
      </div>
      <div className="pager">
        <button aria-label="Previous banner" onClick={()=>step(-1)}><ArrowLeft/></button>
        {issues.map(([k,label],i)=><button key={k} aria-label={label} aria-pressed={i===index} onClick={()=>setIndex(i)}/>)}
        <button aria-label="Next banner" onClick={()=>step(1)}><ArrowRight/></button>
      </div>
    </section>
    <div className="pair">
      {[issues[(index+1)%4],issues[(index+2)%4]].map(([k,label,,,image])=>
        <button className={'mini '+image} key={k} onClick={()=>onRead(k)}>
          <Image src={'/editorial/'+image+'.png'} alt="" width={540} height={360} sizes="(max-width:760px) 46vw, 24vw"/>
          <span>{label}<ArrowUpRight/></span>
        </button>)}
    </div>
  </div>
}

export function Journal({onRead}){
  const [group,select]=useState('All')
  const sets={'All':[6,0,1,2],'At home':[1,5,3],'On the go':[6,4,0],'Unwind':[2,3,5]}
  return <section id="picks">
    <div className="lineTitle"><h2>Editor’s picks</h2><span className="eyebrow">Collection preview</span></div>
    <div className="chips">{Object.keys(sets).map(k=><button key={k} aria-pressed={group===k} onClick={()=>select(k)}>{k}</button>)}</div>
    <div className="picks" key={group}>{sets[group].map(i=>{
      const item=readings[i],d=departments.find(v=>v[2]===i)
      return <button key={i} onClick={()=>onRead(i)}>
        <Image src={item.image?'/editorial/'+item.image+'.png':'/'+d[1]+'.png'} width={580} height={400} alt="" sizes="(max-width:760px) 44vw, 24vw"/>
        <small>{d?.[0]||'Creative tech'}</small>
        <b>{item.title}<ArrowUpRight/></b>
      </button>
    })}</div>
    <div className="guideShelf" id="journal">
      <div><BookOpen/><h2>Short reads</h2><p>Small ideas for everyday spaces.</p></div>
      <div>{[5,3,4].map(i=><button key={i} onClick={()=>onRead(i)}><span>{readings[i].title}</span><Clock3/> 1 min <ArrowUpRight/></button>)}</div>
    </div>
  </section>
}
