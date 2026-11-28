export function duration(seconds) {
  if(!Number.isFinite(seconds)||seconds<0)return '';
  const value=Math.round(seconds);
  return value<60?`${value}s`:`${Math.floor(value/60)}m ${value%60}s`;
}
export default function JobTiming({progress}) {
  if(!progress)return null;
  const values=[];
  if(progress.total_steps>0&&Number.isFinite(progress.step))values.push(`Step ${progress.step} of ${progress.total_steps}`);
  if(duration(progress.elapsed_seconds))values.push(`${duration(progress.elapsed_seconds)} elapsed`);
  if(duration(progress.estimated_remaining_seconds))values.push(`About ${duration(progress.estimated_remaining_seconds)} remaining`);
  if(!values.length)return null;
  return <p className="muted job-timing">{values.join(' · ')}</p>;
}
