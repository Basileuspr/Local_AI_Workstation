import { useEffect, useId, useRef, useState } from "react";
import PaneDialog from './PaneDialog';
import {dialogPane} from '../paneDialog';
import { appTabLabels } from "../navigation";
import { workspaceHelp } from "../workspaceHelp";
import WorkspaceHelpExtras from "./WorkspaceHelpExtras";
import ImageGenerationHelp from "./ImageGenerationHelp";
import LoraHelp from "./LoraHelp";
import HelpSections from "./HelpSections";
import "./WorkspaceInfo.css";

export function WorkspaceHelpContent({ tab, learningRate }) {
  const guide = workspaceHelp[tab];
  if (!guide) return null;
  return <div className="workspace-info-content">
    <div className="workspace-info-purpose">{guide.purpose}</div>
    <HelpSections sections={[["Working alongside other tabs", [
      ["Side pane", tab === "chats"
        ? "Choose Workspace options → Side pane to keep a tool beside this chat. The selection and divider sizes are remembered for this chat."
        : "Use the Side pane selector in the top toolbar to keep another workspace visible, such as Browser beside Generate. Each workspace remembers its selection and divider sizes. Choose None or Unpin × to close the side pane."],
      ["Resize / switch tabs", "Drag the divider to share the available space. Narrow windows stack the panes vertically and allow scrolling. Switching tabs keeps workspace drafts and submitted image generation available; Stop explicitly cancels generation. Model jobs share the Prompt Queue, so GPU work may wait for another job."],
      ["Previews and dialogs", "In a split view, open a preview in either pane and keep using the other. For example, open a Gallery image and type in Chat. Click inside the preview to use its arrow keys or press Escape to close it."],
      ["Scrolling controls", "Long library and editor pages keep their action and filter groups at the top as you scroll. In a small pane, scroll inside the control group or Tab through its controls. Separate groups stack without covering each other. Save and export actions use the same settings and selections as before."],
      ["Typing after dialogs", "Confirmation dialogs keep your draft in place. Cancel or Escape leaves the requested action unapplied. Closing a native file dialog or leaving Browser/Media Manager returns keyboard input to the visible workspace without bringing a background app window forward."],
    ]]]} />
    <HelpSections sections={guide.sections} />
    {tab === "generate" && <ImageGenerationHelp />}
    {tab === "lora" && <LoraHelp learningRate={learningRate} />}
    <HelpSections sections={[["Example", [["Try it", guide.example]]]]} />
    <WorkspaceHelpExtras tab={tab} />
  </div>;
}

export default function WorkspaceInfo({ tab, learningRate, buttonText }) {
  const dialog = useRef(null), trigger = useRef(null), titleId = useId();
  const [guide, setGuide] = useState(null);
  const label = tab === "chats" ? "Chats" : appTabLabels[tab];
  // Routes change while panes stay mounted. Do not carry an open guide into
  // another workspace, and do not remount the work surface to display help.
  useEffect(() => { setGuide(null); }, [tab]);
  if (!workspaceHelp[tab]) return null;
  function closeOnBackdrop(event) {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current.close();
  }
  return <div className="workspace-info">
    <button ref={trigger} type="button" className="workspace-info-button" aria-label={`${label} information`} title={`${label}: information, settings & examples`}
      aria-haspopup="dialog" onClick={() => {
        trigger.current.focus({preventScroll: true});
        setGuide({owner: dialogPane(trigger.current) || document.querySelector('.split-chat > .primary-workspace')});
      }}>
      <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M12 10v7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><circle cx="12" cy="7" r="1" fill="currentColor" /></svg>
      {buttonText && <span>{buttonText}</span>}
    </button>
    <PaneDialog open={!!guide} owner={guide?.owner} ref={dialog} className="workspace-info-dialog" aria-labelledby={titleId} onClick={closeOnBackdrop} onClose={() => {
      setGuide(null);
      if (document.activeElement === document.body) trigger.current?.focus({preventScroll: true});
    }}>
      <header className="workspace-info-heading"><h2 id={titleId}>{label} · information</h2><button type="button" autoFocus onClick={() => dialog.current?.close()} aria-label={`Close ${label} information`}>Close</button></header>
      <WorkspaceHelpContent tab={tab} learningRate={learningRate} />
    </PaneDialog>
  </div>;
}
