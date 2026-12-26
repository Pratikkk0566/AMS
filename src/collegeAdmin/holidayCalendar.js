const iso=d=>d.toISOString().slice(0,10);

export function monthRange(month){
  const [y,m]=month.split('-').map(Number);
  return {
    startDate:`${month}-01`,
    endDate:iso(new Date(Date.UTC(y,m,0)))
  };
}

export function shiftMonth(month,delta){
  const [y,m]=month.split('-').map(Number);
  return iso(new Date(Date.UTC(y,m-1+delta,1))).slice(0,7);
}

export function datesBetween(start,end){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end)return [];
  const d=new Date(`${start}T00:00:00Z`),last=new Date(`${end}T00:00:00Z`),out=[];
  if(!Number.isFinite(+d)||!Number.isFinite(+last)||iso(d)!==start||iso(last)!==end)return [];
  while(d<=last&&out.length<367){
    out.push(iso(d));
    d.setUTCDate(d.getUTCDate()+1);
  }
  return out;
}

export function groupHolidays(rows){
  const buckets=new Map();
  for(const r of rows){
    const key=JSON.stringify([r.name,r.companyId??null]);
    if(!buckets.has(key))buckets.set(key,{name:r.name,companyId:r.companyId,dates:new Set()});
    buckets.get(key).dates.add(r.date);
  }
  const out=[];
  for(const b of buckets.values()){
    let current;
    for(const date of [...b.dates].sort()){
      if(current&&datesBetween(current.endDate,date).length===2)current.endDate=date;
      else{
        current={name:b.name,companyId:b.companyId,startDate:date,endDate:date};
        out.push(current);
      }
    }
  }
  return out.sort((a,b)=>a.startDate.localeCompare(b.startDate));
}

const shortMonthFmt=new Intl.DateTimeFormat("en-IN",{month:"short",timeZone:"UTC"});

export function formatHolidayDates(start,end){
  if(!start)return "";
  const parse=isoStr=>{
    const [y,m,d]=isoStr.split("-").map(Number);
    return {y,m,d,label:`${d} ${shortMonthFmt.format(new Date(Date.UTC(y,m-1,d)))}`};
  };
  const s=parse(start);
  if(!end||end===start)return s.label;
  const e=parse(end);
  if(s.y===e.y&&s.m===e.m)return `${s.d}–${e.d} ${shortMonthFmt.format(new Date(Date.UTC(s.y,s.m-1,s.d)))}`;
  if(s.y===e.y)return `${s.label} → ${e.label}`;
  return `${s.label} ${s.y} → ${e.label} ${e.y}`;
}
