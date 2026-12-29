import {NewYearPicks} from './campaign'

// Keep account access independent of the catalogue service.
const gifts=[
  {name:'Vintage-Style Quartz Wristwatch',slug:'vintage-style-quartz-watch-for-everyday-wear'},
  {name:'Layered Bead Wrap Bracelet',slug:'layered-wrap-bracelet-with-bead-accents-style-5'}
]

export default function AccountSeason({children}){
  return <div className="accountSeason">
    <NewYearPicks picks={gifts}/>
    {children}
  </div>
}
