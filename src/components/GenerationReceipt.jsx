import {generationReceipt} from '../generationReceipt';
import './GenerationReceipt.css';

export default function GenerationReceipt({value,kind='image',label='Submitted settings'}) {
  const {rows,summary}=generationReceipt(value||{},kind);
  return <details className="generation-receipt"><summary>{label} · {summary}</summary>
    <dl>{rows.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
    <small>Recorded for this request. Later edits to the controls do not change it.</small>
  </details>;
}

export function WorkflowReceipts({record}) {
  return <div className="workflow-receipts">{record?.submitted_settings?.length?record.submitted_settings.map((value,index)=>
    <GenerationReceipt key={value.stage_id} value={value} label={`Stage ${index+1} submitted settings`}/>):
    <p className="workflow-muted">This older run has no compact settings receipt. Its saved snapshot retains the original inputs.</p>}</div>;
}
