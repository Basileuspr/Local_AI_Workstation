import ProtectedImage from "../ImagePrivacy";
import ImageThumbnail from "./ImageThumbnail";
import * as api from "../imageWorkflowApi";
import { runIsActive } from "../imageWorkflow";
import WorkflowExportControls from "./WorkflowExportControls";
import {useState} from 'react';
import {useImageRemoval} from './ImageRemovalControls';
import { REFERENCE_FIELDS } from '../generationReference';
import {WorkflowReceipts} from './GenerationReceipt';

export default function WorkflowRunPanel({ record, busy, onStop, onKeep, onUseText, onKeepStitched }) {
  const [removed,setRemoved] = useState([]);
  const outputKey = image => `${record?.id}:${image.id}`;
  const outputs = (record?.outputs || []).filter(image => !removed.includes(outputKey(image)));
  const removal = useImageRemoval(outputs, chosen => setRemoved(ids => [...ids,...chosen.map(outputKey)]), {label:'workflow results',scope:record?.id,disabled:busy,key:outputKey});
  if (!record) return null;
  const active = runIsActive(record);
  return <section className="workflow-card workflow-run" aria-label="Workflow execution">
    <h2>Run · {record.status}</h2>
    <p role="status">{record.phase}{record.stage_number > 0 ? ` · stage ${record.stage_number} of ${record.stage_count}` : ""}</p>
    {record.total_steps > 0 && <><progress aria-label="Current stage progress" value={record.step} max={record.total_steps} /><p>{record.step} / {record.total_steps} steps</p></>}
    <p className="workflow-muted">Run seed: {record.seed}. Later stages use successive seeds.</p>
    <WorkflowReceipts record={record}/>
    {record.error && <p className="workflow-error" role="alert">{record.error}</p>}
    {active && <button type="button" disabled={record.status === "cancelling"} onClick={onStop}>{record.status === "cancelling" ? "Stopping safely…" : "Stop workflow"}</button>}
    {!active && (record.outputs.length > 0 || record.stage_results.length > 0) && <>
      <WorkflowExportControls key={`${record.workflow_id}:${record.id}`} record={record} busy={busy} onKeepStitched={onKeepStitched} />

      {removal.toolbar}
      {outputs.length < record.outputs.length && <button onClick={() => setRemoved([])}>Restore removed results</button>}
      {outputs.map(output => <figure key={output.id}>
        <a href={api.outputUrl(record.workflow_id, record.id, output.id)} target="_blank" rel="noreferrer"><ImageThumbnail alt={`Workflow result, ${output.width} by ${output.height}`} src={api.outputUrl(record.workflow_id, record.id, output.id)} /></a>
        <figcaption>{output.width} × {output.height}</figcaption>
        {removal.controls(output, `workflow result ${output.id}`)}
        <button type="button" disabled={busy || record.accepted_output_ids.includes(output.id)} onClick={() => onKeep(output)}>{record.accepted_output_ids.includes(output.id) ? "Kept as reference" : "Keep as reference"}</button>
      </figure>)}
      {record.stage_results.filter(result => result.text).map(result => <div key={result.stage_id}>
        {result.metadata?.reference_analysis ? <>
          <h3>Likeness and emulation details</h3>
          {Object.entries(REFERENCE_FIELDS).map(([key, label]) => <section key={key}>
            <h4>{label}</h4><p className="workflow-result-text">{result.metadata.reference_analysis[key] || 'No visible detail recorded.'}</p>
            <button type="button" disabled={busy || !result.metadata.reference_analysis[key]?.trim()}
              onClick={() => onUseText(result.metadata.reference_analysis[key])}>Use {label.toLowerCase()} as positive prompt</button>
          </section>)}
          {!!result.metadata.reference_analysis.uncertainties?.length && <p>Review: {result.metadata.reference_analysis.uncertainties.join(' ')}</p>}
        </> : <><h3>Description / OCR result</h3><p className="workflow-result-text">{result.text}</p>
        <button type="button" disabled={busy} onClick={() => onUseText(result.text)}>Use as positive prompt</button>
        </>}
      </div>)}
    </>}
  </section>;
}
