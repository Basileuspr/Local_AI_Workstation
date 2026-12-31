import { useImageGeneration } from "../ImageGenerationContext";
import { QueueRequestStatus, usePromptQueue } from "./PromptQueue";
import ImageGenerationProgress from "./ImageGenerationProgress";
import GenerationReceipt from './GenerationReceipt';

export default function ImageRequests({ active = true }) {
  const { jobs } = usePromptQueue();
  const { requests, stop, stopping, connectionError } = useImageGeneration();
  if (!active || !requests.length) return null;
  return <div className="image-requests" aria-label="Submitted image requests">
    {requests.map(request => {
      const cancelling = stopping?.has(request.id) || request.status === 'cancelling' ||
        jobs.some(job => job.kind === 'image' && job.request_id === request.id && job.status === 'cancelling');
      const offline = !!connectionError && !request.id.startsWith('mobile-');
      return <article key={request.id}>
      <div><span title={request.prompt}>{request.label&&<strong>{request.label}<br/></strong>}{request.prompt}</span><button type="button" disabled={offline || cancelling} onClick={() => stop(request.id)}>{cancelling ? "Stopping…" : "Stop image request"}</button></div>
      {!offline && !cancelling && <QueueRequestStatus requestId={request.id} kind="image" />}
      <GenerationReceipt value={request}/>
      <ImageGenerationProgress requestId={request.id} reportedProgress={request.progress} offline={offline} status={cancelling ? 'cancelling' : request.status} />
    </article>;})}
  </div>;
}
