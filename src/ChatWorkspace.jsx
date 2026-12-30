import { createContext, useContext, useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useStore, useDispatch } from "./useStore";
import { CHAT_PINS_KEY, WORKSPACE_PINS_KEY, loadChatPins, loadWorkspacePins, validChatPin, validWorkspacePin, pinnableTabs, workspacePinnableTabs } from "./chatPins";
import { appTabLabels, resolveActiveTab } from "./navigation";

const Context = createContext(null);
const ActionsContext = createContext(null);
export const useChatWorkspace = () => useContext(Context);
export const useChatWorkspaceActions = () => useContext(ActionsContext);

export function ChatWorkspaceProvider({ children, remember = true }) {
  const state = useStore(), dispatch = useDispatch();
  const [pins, setPins] = useState(() => remember ? loadChatPins() : {}), [storageError, setStorageError] = useState("");
  const [workspacePins, setWorkspacePins] = useState(() => remember ? loadWorkspacePins() : {});
  const [workspaceStorageError, setWorkspaceStorageError] = useState("");
  const activeTab = resolveActiveTab(state.activeSidebarTab);
  // In-pane navigation changes just that pane for the current visit. Leave
  // the saved companion for each workspace/session alone until explicitly set.
  const [pair, setPair] = useState(null);
  const carried = pair?.primary === activeTab && pair.tab !== activeTab ? pair.tab : null;
  const companion = carried ? { kind: "tool", tab: carried } : null;
  const workspacePin = companion || workspacePins[activeTab] || null;
  const key = state.currentSessionId || "draft";
  const previous = useRef(state.currentSessionId), seen = useRef(null);
  const checklistDrafts = useRef(new Map());
  // Creating the first session changes the key one render before storage is
  // migrated. Keep the side pane continuously visible through that render.
  const migratingDraft = !previous.current && state.currentSessionId;
  const savedPin = Object.hasOwn(pins, key) ? pins[key] : (migratingDraft && pins.draft) || null;
  const pin = activeTab !== "chats" || !companion || carried === "chat-attachment" ? savedPin
    : carried === "second-chat" ? {kind:"chat", sessionId:pair.sessionId} : companion;
  const setPin = useCallback(value => {
    setPair(null);
    const clean = validChatPin(value);
    setPins(current => { const next = { ...current }; if (clean) next[key] = clean; else delete next[key]; return next; });
  }, [key]);
  const canPinList = activeTab === "chats" && (!pin || pin.kind === "message");
  const actions = useMemo(() => ({ setPin, checklistDrafts, canPinList }), [setPin, canPinList]);
  function setWorkspacePin(value) {
    setPair(null);
    const clean = validWorkspacePin(activeTab, value);
    setWorkspacePins(current => {
      const next = { ...current };
      if (clean) next[activeTab] = clean; else delete next[activeTab];
      return next;
    });
  }
  useEffect(() => {
    if (!remember) return;
    try { localStorage.setItem(CHAT_PINS_KEY, JSON.stringify(pins)); setStorageError(""); }
    catch { setStorageError("The side pane works, but its selection could not be remembered on this device."); }
  }, [pins, remember]);
  useEffect(() => {
    if (!remember) return;
    try { localStorage.setItem(WORKSPACE_PINS_KEY, JSON.stringify(workspacePins)); setWorkspaceStorageError(""); }
    catch { setWorkspaceStorageError("The side pane works, but its selection could not be remembered on this device."); }
  }, [workspacePins, remember]);
  useEffect(() => {
    if (!previous.current && state.currentSessionId) setPins(current => {
      if (!current.draft) return current;
      const next = { ...current, [key]: current[key] || current.draft }; delete next.draft; return next;
    });
    previous.current = state.currentSessionId;
  }, [state.currentSessionId, key]);
  useEffect(() => {
    const artifacts = state.conversationHistory.flatMap(message => (message.artifacts || []).filter(item => item.kind === "docx"));
    const ids = new Set(artifacts.map(item => item.id));
    // Loading a historical chat does not open an old attachment unexpectedly.
    if (seen.current?.key === key && state.activeSidebarTab === "chats") {
      const created = artifacts.filter(item => !seen.current.ids.has(item.id)).at(-1);
      if (created && (!pin || pin.kind === "document")) setPin({ kind: "document", artifactId: created.id });
    }
    seen.current = { key, ids };
  }, [key, state.conversationHistory, state.activeSidebarTab]);
  const artifact = pin?.kind === "document" ? state.conversationHistory.flatMap(message => message.artifacts || []).find(item => item.id === pin.artifactId && item.kind === "docx") : null;
  const message = pin?.kind === "message" ? state.conversationHistory.find(item => item.id === pin.messageId) : null;
  const title = pin?.kind === "chat" ? "Chat B · Separate conversation" : pin?.kind === "tool" ? appTabLabels[pin.tab] : pin?.kind === "document" ? artifact?.name || "Document" : "Checklist";
  function pinTool(tab) { setPin({ kind: "tool", tab }); dispatch({ type: "SET_SIDEBAR_TAB", payload: "chats", primary: true }); }
  return <Context.Provider value={{ pin, setPin, pinTool, artifact, message, title, storageError, checklistDrafts,
    workspacePin, setWorkspacePin, workspaceStorageError, setPair, carried }}>
    <ActionsContext.Provider value={actions}>{children}</ActionsContext.Provider>
  </Context.Provider>;
}

export function WorkspacePinControls({ activeTab }) {
  const workspace = useChatWorkspace();
  if (!workspace || activeTab === "chats") return null;
  return <label className="chat-pin-picker">Side pane
    <select aria-label="Side pane workspace" value={workspace.workspacePin?.tab || ""}
      onChange={event => workspace.setWorkspacePin(event.target.value ? { kind: "tool", tab: event.target.value } : null)}>
      <option value="">None</option>
      {workspace.carried === 'second-chat' && <option value="second-chat">Chat B</option>}
      {workspace.carried === 'chat-attachment' && <option value="chat-attachment">{workspace.title}</option>}
      {workspacePinnableTabs.filter(tab => tab !== activeTab).map(tab => <option value={tab} key={tab}>{appTabLabels[tab]}</option>)}
    </select>
  </label>;
}

export function ChatPinControls({ activeTab }) {
  const workspace = useChatWorkspace();
  if (!workspace) return null;
  if (activeTab !== "chats") return pinnableTabs.includes(activeTab)
    ? <button type="button" onClick={() => workspace.pinTool(activeTab)} title="Keep this tool open beside the current chat">Pin beside chat</button> : null;
  return <label className="chat-pin-picker">Side pane
    <select aria-label="Pin tool beside chat" value={workspace.pin?.kind === "chat" ? "chat" : workspace.pin?.kind === "tool" ? workspace.pin.tab : workspace.pin ? "attachment" : ""}
      onChange={event => workspace.setPin(event.target.value === "chat" ? { kind: "chat" } : event.target.value ? { kind: "tool", tab: event.target.value } : null)}>
      <option value="">None</option>
      <option value="chat">Second chat</option>
      {workspace.pin && !["tool", "chat"].includes(workspace.pin.kind) && <option value="attachment" disabled>{workspace.title}</option>}
      {pinnableTabs.map(tab => <option value={tab} key={tab}>{appTabLabels[tab]}</option>)}
    </select>
  </label>;
}
