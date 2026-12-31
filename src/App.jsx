import { lazy, Suspense, useEffect, useLayoutEffect, useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { actionPane } from './paneDialog';
import { StoreProvider, useStore, useDispatch, useRefs } from "./useStore.jsx";
import * as api from "./api";
import { notifyModelChange } from "./modelRevision";
import { statusObserver } from "./appPolling";
import { mergeKnownModels, reconcileChatModel, modelInventoryKey } from "./modelCatalog";
import { pickPreferences, savePreferences } from "./preferences";
import { appTabLabels, clearRefreshNavigation, rememberRefreshNavigation, saveNavigation, resolveActiveTab } from "./navigation";
import { ChatWorkspaceProvider, useChatWorkspace } from "./ChatWorkspace";
import { workspaceVisible } from "./chatPins";
import ChatSideContent from "./components/ChatSideContent";
import SecondChat from "./components/SecondChat";
import ChatActivityNotice from "./components/ChatActivityNotice";
import { DualChatProvider, ChatPaneProvider, useDualChat } from "./ChatPane";
import { chatModelChoice } from "./chatModelChoices";
import { recentTurnStart } from './contextMemory';
import { profileForModel } from './modelProfiles';
import { useMobileSync } from '../mobile-companion/desktop/useMobileSync';

import { ImageGenerationProvider } from "./ImageGenerationContext";
import { AnalyzeIterateProvider } from "./AnalyzeIterateContext";
import { ImagePrivacyProvider } from "./ImagePrivacy";
import EmojiPicker from "./components/EmojiPicker";
import ImageReview from "./components/ImageReview";
import Sidebar from "./components/Sidebar";
import AppLayout from "./components/AppLayout";
const MediaManager = lazy(() => import('./components/MediaManager'));
const ImageManager = lazy(() => import('./components/ImageManager'));
import ImageEditor from "./components/ImageEditor";
import { ImageDestinationsProvider } from "./ImageDestinations";
import Header from "./components/Header";
import SettingsPanel from "./components/SettingsPanel";
import MessageList from "./components/MessageList";
import InputBar from "./components/InputBar";
const PromptIndex = lazy(() => import('./components/PromptIndex'));
const ImageStudio = lazy(() => import('./components/GenerationWorkspace'));
const LoraStudio = lazy(() => import('./components/LoraStudio'));
const ImageWorkflows = lazy(() => import('./components/ImageWorkflows'));
const FaceStudio = lazy(() => import('./components/FaceStudio'));
const CharacterStudio = lazy(() => import('./components/CharacterStudio'));
import Toast from "./components/Toast";
const Dashboard = lazy(() => import('./components/Dashboard'));
const InfoCenter = lazy(() => import('./components/InfoCenter'));
import PromptQueue, { PromptQueueProvider } from "./components/PromptQueue";
const KnowledgeVault = lazy(() => import('./components/KnowledgeVault'));
import Tools, { MarkdownViewer } from "./components/Tools";
const ShortcutRegistry = lazy(() => import('./components/ShortcutRegistry'));
const CodeViewer = lazy(() => import('./components/CodeViewer'));
import DesignWorkspace from './components/DesignWorkspace';
const DesignPlayground = lazy(() => import('./components/DesignPlayground'));
const Coordinator = lazy(() => import('./components/Coordinator'));
const TestingLab = lazy(() => import('./components/TestingLab'));
const DurableMemory = lazy(() => import('./components/DurableMemory'));
const ReferenceDesk = lazy(() => import('./components/ReferenceDesk'));
const ReverseEngineer = lazy(() => import('./components/ReverseEngineer'));
const PhoneWorkspace = lazy(() => import('../mobile-companion/desktop/PhoneWorkspace'));
const ViewerBrowser = lazy(() => import('./components/ViewerBrowser'));
const ReelsAnalyzer = lazy(() => import('./components/ReelsAnalyzer'));
const WebWorkspace = lazy(() => import('./components/WebWorkspace'));
const ModelViewer = lazy(() => import('./components/ModelViewer'));
const LocalFiles = lazy(() => import('./components/LocalFiles'));
const DocumentEditor = lazy(() => import('./components/DocumentEditor'));
const Slicer = lazy(() => import('./components/Slicer'));
const AppIntegrations = lazy(() => import('./components/AppIntegrations'));
const StylingLibrary = lazy(() => import('./components/StylingLibrary'));
const SoundMixer = lazy(() => import('./components/SoundMixer'));
const SpreadsheetViewer = lazy(() => import('./components/SpreadsheetViewer'));
const CanvasWorkspace = lazy(() => import('./components/CanvasPaintWorkspace'));
const ActionsWorkspace = lazy(() => import('./components/ActionsWorkspace'));
import FileConverter from "./components/FileConverter";
const FilePackager = lazy(() => import('./components/FilePackager'));
const HashAuditor = lazy(() => import('./components/HashAuditor'));
const FolderReview = lazy(() => import('./components/FolderReview'));
const GifMakerWorkspace = lazy(() => import('./components/GifMaker').then(module => ({ default: module.GifMakerWorkspace })));
import AudioWorkspace from "./components/AudioWorkspace";
const LearningUniversity = lazy(() => import('./components/LearningUniversity'));
const NeuralNetworkVisualizer = lazy(() => import('./components/NeuralNetworkVisualizer'));
const BreakRoom = lazy(() => import('./components/BreakRoom'));
const CharacterCreator = lazy(() => import('./components/CharacterCreator'));
import {CharacterWorkspaceProvider} from './CharacterWorkspace';
import { get as getWorkflow } from "./imageWorkflowApi";
import { useAppPopupDismissal } from './useDismissiblePopup';
import useSessionGallery from './useSessionGallery';

function AppInner() {
  useAppPopupDismissal();
  const state = useStore();
  const chatWorkspace = useChatWorkspace();
  const galleryVisible = workspaceVisible(resolveActiveTab(state.activeSidebarTab), chatWorkspace.pin, 'images', chatWorkspace.workspacePin);
  const sessionGallery = useSessionGallery(galleryVisible);
  const chats = useDualChat();
  const chatState = useRef(chats); chatState.current = chats;
  const dualChat = state.activeSidebarTab === "chats" && chatWorkspace.pin?.kind === "chat";
  const secondaryVisible = dualChat || chatWorkspace.carried === "second-chat";
  const [secondChatUsed, setSecondChatUsed] = useState(dualChat);
  useEffect(() => { if (secondaryVisible) setSecondChatUsed(true); }, [secondaryVisible]);
  useEffect(() => { if (!secondaryVisible) chats.setFocused("primary"); }, [secondaryVisible, chats.setFocused]);
  const latestState = useRef(state);
  latestState.current = state;
  const dispatch = useDispatch();
  useMobileSync(state, dispatch);
  const refs = useRefs();
  const sessionNavigation = useRef(0);
  const [startupNavigation] = useState(state.startupNavigation);
  useEffect(() => { clearRefreshNavigation(); }, []);
  const [refreshing, setRefreshing] = useState(false);
  const [imageLibraryTarget, setImageLibraryTarget] = useState(null);
  const [queueDataset, setQueueDataset] = useState(null);
  const [codingRequest, setCodingRequest] = useState(null);
  const [queueGeneration, setQueueGeneration] = useState(null);
  const [viewerInputs,setViewerInputs] = useState({});
  const [designExample, setDesignExample] = useState(null);
  function addDesignExample(id) {
    setDesignExample({ id });
    dispatch({ type: 'SET_SIDEBAR_TAB', payload: 'design-programming', sourceTab: 'styling-library' });
  }
  function openBrowserSource(source, sourceTab = 'browser') {
    if(!['html','css','js'].includes(source.kind))return;
    setViewerInputs(current=>({...current,[source.kind]:source}));
    dispatch({type:'SET_SIDEBAR_TAB',sourceTab,payload:`${source.kind}-viewer`});
  }
  useEffect(() => {
    saveNavigation(state.activeSidebarTab, state.currentSessionId);
  }, [state.activeSidebarTab, state.currentSessionId]);

  async function refreshCurrentView() {
    setRefreshing(true);
    saveNavigation(state.activeSidebarTab, state.currentSessionId);
    try {
      if (state.activeSidebarTab === "media-manager" && window.workstationDesktop?.refreshMediaManager) {
        const result = await window.workstationDesktop.refreshMediaManager();
        if (result?.error) throw new Error(result.error);
      }
      rememberRefreshNavigation(state.activeSidebarTab, state.currentSessionId);
      window.location.reload();
    } catch (error) {
      setRefreshing(false);
      dispatch({ type: "SHOW_TOAST", payload: { message: error.message || "Could not refresh this view", type: "error" } });
    }
  }
  useEffect(() => {
    const notice = localStorage.getItem("app-reset-notice");
    if (notice) {
      dispatch({ type: "SET_SIDEBAR_TAB", payload: "dashboard" });
    }
  }, [dispatch]);
  useEffect(() => {
    savePreferences(pickPreferences(state));
  }, [
    state.appearance,
    state.chatWidth,
    state.startupBehavior,
    state.activeProfile,
    state.temperature,
    state.topP,
    state.topK,
    state.repeatPenalty,
    state.numPredict,
    state.responseLength,
    state.systemPrompt,
    state.responseStyle,
    state.selectedModel,
    state.modelProfiles,
    state.modelOrder,
    state.knowledgeScopes,
    state.summaryModel,
    state.useKnowledgeBase,
    state.roleplay,
    state.imageSettings,
    state.voiceOutput,
    state.soundOutput,
    state.soundMixer,
    state.customProfiles,
    state.activeCustomProfileId,
    state.activeLoraProjectId,
  ]);

  // --- Initialize on mount ---
  useEffect(() => {
    // One probe reports the backend and everything it depends on, so a
    // dependency problem can be named instead of showing "almost ready".
    let stopped = false;
    let refreshingStatus = false;
    let initialized = false;
    let catalogKey = null;
    async function refreshStatus(status) {
      if (refreshingStatus || stopped) return;
      refreshingStatus = true;
      try {
        if (stopped) return;
        dispatch({ type: "SET_SERVICE_STATUS", payload: status });
        dispatch({ type: "SET_CONNECTED", payload: Boolean(status?.backend?.ok) });
        if (status?.backend?.ok) {
          if (!initialized) {
            await init();
            initialized = true;
          }
          const nextKey = modelInventoryKey(status);
          if (!status.ollama?.reachable) catalogKey = null;
          else if (catalogKey !== nextKey && !latestState.current.isGenerating) {
            if (await refreshModels(status)) catalogKey = nextKey;
          }
        } else catalogKey = null;
      } catch (error) {
        if (!stopped) dispatch({ type: "SET_MODELS_ERROR", payload: error.message || "Local services are still loading." });
      } finally { refreshingStatus = false; }
    }

    async function refreshModels(status) {
        const { models: rawModels, error } = await api.loadModels();
        if (stopped) return;
        if (error) {
          dispatch({ type: "SET_MODELS_ERROR", payload: error });
          return false;
        }
        const models = mergeKnownModels(rawModels);
        dispatch({ type: "SET_MODELS", payload: models });
        notifyModelChange();
        dispatch({ type: "SET_MODELS_ERROR", payload: error });

        if (models.length > 0 && !latestState.current.isGenerating) {
          dispatch({
            type: "SET_SELECTED_MODEL",
            payload: reconcileChatModel(models, latestState.current.selectedModel, {
              preferSmall: status.capabilities?.prefer_small_chat_model === true,
            }),
          });
        }
        return true;
    }

    async function init() {
        // Populate the sidebar without opening or creating a conversation.
        // A one-time explicit Refresh may reopen its selected session.
        const sessions = await api.listSessions();
        if (stopped) return;
        dispatch({ type: "SET_SESSIONS", payload: sessions });
        if (startupNavigation.sessionId && sessionNavigation.current === 0) {
          const savedSession = sessions.find(session => session.id === startupNavigation.sessionId);
          if (savedSession) await handleLoadSession(savedSession.id);
        }
    }

    const detach = statusObserver().subscribe({ data: status => { void refreshStatus(status); },
      error: error => { if (!stopped) {
        dispatch({ type: "SET_SERVICE_STATUS", payload: { backend: { ok: false }, ollama: { reachable: false, error: "backend_unreachable" } } });
        dispatch({ type: "SET_CONNECTED", payload: false });
        dispatch({ type: "SET_MODELS_ERROR", payload: error.message || "Local services are still loading." });
      } } });
    return () => { stopped = true; detach(); };
  }, []);

  // --- Sidebar refresh ---
  const pinnedChat = chatWorkspace.workspacePin?.tab === 'chats';
  async function refreshSidebar() {
    try {
      if (state.activeSidebarTab === "chats" || pinnedChat) {
        const sessions = await api.listSessions();
        dispatch({ type: "SET_SESSIONS", payload: sessions });
      }
      if (state.activeSidebarTab === "knowledge") {
        const docs = await api.listKnowledgeBase();
        dispatch({ type: "SET_KB_DOCUMENTS", payload: docs });
      }
    } catch (err) {
      console.error("Failed to refresh sidebar:", err);
    }
  }

  // Refresh sidebar when tab changes
  useEffect(() => {
    refreshSidebar();
  }, [state.activeSidebarTab, pinnedChat]);

  // --- Session actions ---
  const handleNewChat = useCallback(() => {
    ++sessionNavigation.current;
    refs.pendingChatCreation = null;
    chats.setFocused("primary");
    dispatch({ type: "START_NEW_CHAT" });
  }, [dispatch, refs, chats.setFocused]);

  // Used only by explicit submissions that need a persistent session.
  const handleCreateChat = useCallback(async () => {
    const navigation = ++sessionNavigation.current;
    try {
      const session = await api.createSession();
      if (navigation !== sessionNavigation.current) return session;
      dispatch({
        type: "SET_SESSION",
        payload: {
          id: session.id, revision: session.revision,
          messages: [],
          title: "New Chat",
          memorySummary: session.memory_summary || "",
          summarizedMessageCount: session.summarized_message_count || 0,
        },
      });
      const sessions = await api.listSessions();
      dispatch({ type: "SET_SESSIONS", payload: sessions });
      return session;
    } catch (err) {
      console.error("Failed to create session:", err);
      return null;
    }
  }, [dispatch]);

  const handleLoadSession = useCallback(
      async (sessionId, targetMessageId = "") => {
        const owner = actionPane();
        const sourceTab = owner?.dataset.captureTab;
        const navigation = ++sessionNavigation.current;
        const showSecondary = async () => {
          const other = refs.chatNeighbor || refs.oppositePane?.(sourceTab);
          if (other && !["chats","second-chat","chat-attachment"].includes(other)) {
            dispatch({ type:"SET_SIDEBAR_TAB", payload:other, primary:true });
            chatWorkspace.setPair({primary:other, tab:"second-chat"});
          } else {
            chatWorkspace.setPin({ kind:"chat", sessionId });
            dispatch({ type:"SET_SIDEBAR_TAB", payload:"chats", primary:true });
          }
          chats.setFocused("secondary");
          if (targetMessageId && chats.controller.current) return chats.controller.current.load(sessionId, targetMessageId);
          return true;
        };
        if (sessionId === chatState.current.secondary.sessionId) return showSecondary();
        try {
          const session = await api.loadSession(sessionId);
          if (navigation !== sessionNavigation.current || owner?.hidden || owner?.isConnected === false) return false;
          if (sessionId === chatState.current.secondary.sessionId) return showSecondary();
          if (sourceTab && latestState.current.activeSidebarTab === "chats") {
            if (refs.chatNeighbor) chatWorkspace.setPair({primary:"chats", tab:refs.chatNeighbor});
            else if (refs.oppositePane("chats") === "second-chat")
              chatWorkspace.setPair({primary:"chats", tab:"second-chat", sessionId:chatState.current.secondary.sessionId});
          }
        dispatch({
          type: "SET_SESSION",
          payload: {
            id: session.id, revision: session.revision,
            messages: session.messages || [],
            title: session.title,
            memorySummary: session.memory_summary || "",
            summarizedMessageCount: session.summarized_message_count || 0,
            selectedModel: chatModelChoice(session.id, session.model, latestState.current.selectedModel, latestState.current.models),
          },
        });
        const sessions = await api.listSessions();
        dispatch({ type: "SET_SESSIONS", payload: sessions });
          if (targetMessageId && navigation === sessionNavigation.current) {
          dispatch({ type: "SET_SIDEBAR_TAB", payload: "chats", sourceTab });
          dispatch({ type: "SET_SCROLL_TARGET", payload: targetMessageId });
        }
      } catch (err) {
        console.error("Failed to load session:", err);
        return false;
      }
      return true;
    },
    [dispatch, chatWorkspace.setPin, chats.setFocused]
  );

  const handleSessionSaved = useCallback(async () => {
    sessionGallery.refresh();
    const sessions = await api.listSessions();
    dispatch({ type: "SET_SESSIONS", payload: sessions });
  }, [dispatch, sessionGallery.refresh]);

  async function openQueueDestination(destination) {
    const sourceTab = actionPane()?.dataset.captureTab;
    if (destination.sessionId && destination.sessionId !== state.currentSessionId) {
      if (!await handleLoadSession(destination.sessionId)) throw new Error("The source chat could not be opened. It may have been removed.");
    }
    if (destination.tab === 'chats' && destination.sessionId === chatState.current.secondary.sessionId) return;
    if (destination.workflowId) {
      const workflow = await getWorkflow(destination.workflowId);
      dispatch({ sourceTab, type: workflow.mode === "scene" ? "OPEN_ITERATIVE_SCENE" : "OPEN_IMAGE_WORKFLOW", payload: destination.workflowId });
      return;
    }
    if (destination.projectId) dispatch({ type: "SET_ACTIVE_LORA_PROJECT", payload: destination.projectId });
    if (destination.datasetId) setQueueDataset({ id: destination.datasetId, request: Date.now() });
    if (destination.tab === 'generate') setQueueGeneration({mode: destination.generationMode || 'images', request: Date.now()});
    dispatch({ sourceTab, type: "SET_SIDEBAR_TAB", payload: destination.tab });
  }

  const handleSessionRenamed = useCallback(async () => {
    const sessions = await api.listSessions();
    dispatch({ type: "SET_SESSIONS", payload: sessions });
  }, [dispatch]);

  const handleCompactMemory = useCallback(async () => {
    if (!state.currentSessionId || recentTurnStart(state.conversationHistory) <= state.summarizedMessageCount) {
      dispatch({ type: "SHOW_TOAST", payload: { message: "More chat history is needed before compaction", type: "" } });
      return;
    }

    const compactUntil = recentTurnStart(state.conversationHistory);
    const messages = state.conversationHistory.slice(state.summarizedMessageCount, compactUntil);
    if (messages.length === 0) {
      dispatch({ type: "SHOW_TOAST", payload: { message: "Recent context is already retained", type: "" } });
      return;
    }

    try {
      const result = await api.compactMemory({
        sessionId: state.currentSessionId,
        model: state.summaryModel || state.selectedModel,
        contextWindow: profileForModel(state, state.summaryModel || state.selectedModel).contextWindow,
        previousSummary: state.memorySummary,
        messages,
        targetTokens: 700,
        exclusiveModel: dualChat,
      });
      const memorySummary = result.summary || state.memorySummary;
      const saved = await api.updateSessionMetadata(state.currentSessionId, {
        memorySummary,
        summarizedMessageCount: result.summary?.trim() ? compactUntil : state.summarizedMessageCount,
        expectedRevision: state.sessionRevision,
      });
      dispatch({ type: "SESSION_METADATA_SAVED", payload: saved, expectedRevision: state.sessionRevision });
      dispatch({ type: "SHOW_TOAST", payload: { message: "Conversation context compacted", type: "success" } });
    } catch (error) {
      dispatch({ type: "SHOW_TOAST", payload: { message: error.message || "Could not compact context", type: "error" } });
    }
  }, [dispatch, state]);

  // Keep chat mounted while dedicated workspaces occupy the main pane.
  const activeTab = resolveActiveTab(state.activeSidebarTab);
  const visible = tab => workspaceVisible(activeTab, chatWorkspace.pin, tab, chatWorkspace.workspacePin);
  const deskVisible = visible('reference-desk');
  const [deskUsed, setDeskUsed] = useState(false);
  useEffect(() => { if (deskVisible) setDeskUsed(true); }, [deskVisible]);
  const pinnedTab = activeTab === "chats"
    ? dualChat ? "second-chat" : chatWorkspace.pin?.kind === "tool" ? chatWorkspace.pin.tab : chatWorkspace.pin ? "chat-attachment" : null
    : chatWorkspace.workspacePin?.tab || null;
  const {setPair} = chatWorkspace;
  useLayoutEffect(() => {
    refs.chatNeighbor = activeTab === 'chats' && chatWorkspace.pin?.kind === 'tool' ? pinnedTab
      : activeTab !== 'chats' && (pinnedTab === 'chats' || pinnedTab === 'second-chat') ? activeTab : null;
    refs.oppositePane = source => source === activeTab ? pinnedTab : source && source === pinnedTab ? activeTab : null;
    refs.routeWorkspace = (action, destination) => {
      if (action.primary) { setPair(null); return action; }
      const source = action.sourceTab || actionPane()?.dataset.captureTab;
      const target = resolveActiveTab(destination);
      if (source && source !== activeTab && source !== pinnedTab) return null;
      if (destination === 'coding-coordinator') setCodingRequest({});
      if (target === 'generate' && action.generationMode) setQueueGeneration({mode:action.generationMode});
      if (!pinnedTab) return action;
      if (target === pinnedTab) return {...action, pinnedTab:destination};
      if (action.type === "START_NEW_CHAT" && target === activeTab && pinnedTab !== "chat-attachment")
        setPair({primary:activeTab, tab:pinnedTab, sessionId:chatState.current.secondary.sessionId});
      if (target !== activeTab && source) {
        if (source === pinnedTab) {
          setPair({primary:activeTab, tab:target});
          return {...action, pinnedTab:destination};
        }
        setPair({primary:target, tab:pinnedTab, sessionId:chatState.current.secondary.sessionId});
      }
      return action;
    };
    return () => { delete refs.routeWorkspace; };
  }, [refs, activeTab, pinnedTab, chatWorkspace.pin?.kind, setPair]);
  const pinnedTitle = pinnedTab === 'second-chat' ? 'Chat B · Separate conversation'
    : activeTab === "chats" || pinnedTab === 'chat-attachment' ? chatWorkspace.title : appTabLabels[pinnedTab];
  const [modelViewerUsed, setModelViewerUsed] = useState(false);
  const modelViewerVisible = visible("3d-viewer");
  useEffect(() => { if (modelViewerVisible) setModelViewerUsed(true); }, [modelViewerVisible]);
  const [designUsed, setDesignUsed] = useState(false);
  const designTabFocus = useRef(null);
  const designVisible = visible('design-programming');
  useEffect(() => { if (designVisible) setDesignUsed(true); }, [designVisible]);
  const designPane = (tab, content) => <div className="pane" data-capture-tab={tab} hidden={!visible(tab)}>
    <DesignWorkspace tab={tab} active={visible(tab)} pendingFocus={designTabFocus}
      onNavigate={target => dispatch({ type: 'SET_SIDEBAR_TAB', payload: target, sourceTab: tab })}>{content}</DesignWorkspace>
  </div>;

  return (
    <ImageGenerationProvider onSessionSaved={handleSessionSaved}>
    <AnalyzeIterateProvider>
    <ImageDestinationsProvider>
    <CharacterWorkspaceProvider onNavigate={tab => dispatch({type:'SET_SIDEBAR_TAB',payload:tab})} onOpenDestination={openQueueDestination}>
      <AppLayout activityNotice={<ChatActivityNotice />} activeTab={activeTab} onRefresh={refreshCurrentView} refreshing={refreshing}
        pinnedTab={pinnedTab} pinnedTitle={pinnedTitle}
        onUnpin={() => activeTab === "chats" ? chatWorkspace.setPin(null) : chatWorkspace.setWorkspacePin(null)}
        pinNotice={activeTab === "chats" ? chatWorkspace.storageError : chatWorkspace.workspaceStorageError}
        sidebar={closeNavigation => <Sidebar pinnedTab={pinnedTab}
        imagesActive={visible("images")}
        imageGalleryError={sessionGallery.error}
        imageLibraryTarget={imageLibraryTarget}
        onNavigate={closeNavigation}
        onNewChat={() => { closeNavigation(); return handleNewChat(); }}
        onLoadSession={(...args) => { closeNavigation(); return handleLoadSession(...args); }}
      />}>
        {/*
          Every pane stays mounted and is hidden with CSS rather than being
          swapped out. Switching tabs used to unmount the whole chat pane, and
          the message box is uncontrolled, so a half-typed message existed only
          in the DOM and died with the component. The same applied to the image
          studio's result and the transcript's scroll position.
        */}
          <div className="pane" data-capture-tab="media-manager" hidden={!visible("media-manager")}><MediaManager active={visible("media-manager")} /></div>
          <div className="pane" data-capture-tab="image-manager" hidden={!visible("image-manager")}><ImageManager active={visible("image-manager")} /></div>
          <div className="pane" data-capture-tab="knowledge" hidden={!visible("knowledge")}><KnowledgeVault active={visible("knowledge")} /></div>
          <div className="pane" data-capture-tab="memory" hidden={!visible('memory')}><Suspense fallback={<p>Opening Memory…</p>}><DurableMemory active={visible('memory')} /></Suspense></div>
          <div className="pane" data-capture-tab="reference-desk" hidden={!deskVisible}>
            {(deskVisible || deskUsed) && <Suspense fallback={<p>Opening Reference Desk…</p>}><ReferenceDesk active={deskVisible} /></Suspense>}
          </div>
          <div className="pane" data-capture-tab="tools" hidden={!visible("tools")}><Tools /></div>
          <div className="pane" data-capture-tab="shortcuts" hidden={!visible("shortcuts")}><ShortcutRegistry /></div>
          {designPane('design-programming', (designVisible || designUsed) && <Suspense fallback={<p>Opening UI Playground…</p>}><DesignPlayground active={designVisible} incomingExample={designExample} onEdit={source => openBrowserSource(source, 'design-programming')} /></Suspense>)}
          {designPane('markdown', <MarkdownViewer />)}
          <div className="pane" data-capture-tab="coordinator" hidden={!visible('coordinator')}><Suspense fallback={<p>Opening Coordinator…</p>}><Coordinator active={visible('coordinator')} legacyCoding={state.activeSidebarTab === 'coding-coordinator'} codingRequest={codingRequest} onNavigate={tab => dispatch({ type: 'SET_SIDEBAR_TAB', payload: tab })}/></Suspense></div>
          <div className="pane" data-capture-tab="testing-lab" hidden={!visible('testing-lab')}><Suspense fallback={<p>Opening Testing Lab…</p>}><TestingLab active={visible('testing-lab')} /></Suspense></div>
          <div className="pane" data-capture-tab="reverse-engineer" hidden={!visible('reverse-engineer')}><Suspense fallback={<p>Opening Reverse Engineer…</p>}><ReverseEngineer active={visible('reverse-engineer')} /></Suspense></div>
          <div className="pane" data-capture-tab="phone" hidden={!visible('phone')}><Suspense fallback={<p>Opening Phone…</p>}><PhoneWorkspace active={visible('phone')} /></Suspense></div>
          <div className="pane" data-capture-tab="browser" hidden={!visible("browser")}><ViewerBrowser active={visible("browser")} onOpenSource={openBrowserSource}/></div>
          <div className="pane" data-capture-tab="reels-analyzer" hidden={!visible("reels-analyzer")}><Suspense fallback={<p>Opening Reels Analyzer…</p>}><ReelsAnalyzer active={visible("reels-analyzer")} models={state.models} defaultModel={state.summaryModel||state.selectedModel}/></Suspense></div>
          <div className="pane" data-capture-tab="web-system" hidden={!visible("web-system")}><Suspense fallback={<p>Opening web workspace…</p>}><WebWorkspace active={visible("web-system")} models={state.models} defaultModel={state.summaryModel||state.selectedModel} chatModel={state.selectedModel} onOpenSession={async id => {const loaded=await handleLoadSession(id);if(loaded && id!==chatState.current.secondary.sessionId)dispatch({type:'SET_SIDEBAR_TAB',payload:'chats',sourceTab:'web-system'});return loaded;}} isGenerating={state.isGenerating}/></Suspense></div>
          <div className="pane" data-capture-tab="3d-viewer" hidden={!modelViewerVisible}>{(modelViewerVisible || modelViewerUsed) && <Suspense fallback={<p>Opening 3D Viewer & Editor…</p>}><ModelViewer /></Suspense>}</div>
          <div className="pane" data-capture-tab="local-files" hidden={!visible("local-files")}><Suspense fallback={<p>Opening Local Files…</p>}><LocalFiles active={visible("local-files")}/></Suspense></div>
          <div className="pane" data-capture-tab="document-editor" hidden={!visible("document-editor")}><Suspense fallback={<p>Opening Document Editor…</p>}><DocumentEditor active={visible("document-editor")}/></Suspense></div>
          {designPane('html-viewer', <CodeViewer kind="html" incoming={viewerInputs.html} />)}
          {designPane('css-viewer', <CodeViewer kind="css" incoming={viewerInputs.css} />)}
          {designPane('styling-library', <Suspense fallback={<p>Opening Styling Library…</p>}><StylingLibrary active={visible('styling-library')} onEdit={source => openBrowserSource(source, 'styling-library')} onAddToPlayground={addDesignExample} /></Suspense>)}
          <div className="pane" data-capture-tab="sound-mixer" hidden={!visible("sound-mixer")}><Suspense fallback={<p>Opening Sound Mixer…</p>}><SoundMixer active={visible("sound-mixer")}/></Suspense></div>
          {designPane('js-viewer', <CodeViewer kind="js" incoming={viewerInputs.js} />)}
          <div className="pane" data-capture-tab="spreadsheets" hidden={!visible("spreadsheets")}><SpreadsheetViewer /></div>
          <div className="pane" data-capture-tab="canvas" hidden={!visible("canvas")}><CanvasWorkspace /></div>
          <div className="pane" data-capture-tab="actions" hidden={!visible("actions")}><ActionsWorkspace active={visible('actions')} /></div>
          <div className="pane" data-capture-tab="converter" hidden={!visible("converter")}><FileConverter /></div>
          <div className="pane" data-capture-tab="slicer" hidden={!visible("slicer")}><Suspense fallback={<p>Opening Slicer…</p>}><Slicer active={visible("slicer")}/></Suspense></div>
          <div className="pane" data-capture-tab="integrations" hidden={!visible("integrations")}><Suspense fallback={<p>Opening linked applications…</p>}><AppIntegrations active={visible("integrations")}/></Suspense></div>
          <div className="pane" data-capture-tab="packager" hidden={!visible("packager")}><FilePackager /></div>
          <div className="pane" data-capture-tab="hash-auditor" hidden={!visible("hash-auditor")}><HashAuditor active={visible("hash-auditor")} /></div>
          <div className="pane" data-capture-tab="folder-review" hidden={!visible("folder-review")}><FolderReview active={visible("folder-review")} models={state.models} defaultModel={state.summaryModel || state.selectedModel} /></div>
          <div className="pane" data-capture-tab="gif-maker" hidden={!visible("gif-maker")}><GifMakerWorkspace active={visible("gif-maker")}/></div>
          <div className="pane" data-capture-tab="audio" hidden={!visible("audio")}><AudioWorkspace active={visible("audio")}/></div>
          <div className="pane" data-capture-tab="university" hidden={!visible("university")}><LearningUniversity course="university" onOpenWorkspace={tab => dispatch({type:'SET_SIDEBAR_TAB',payload:tab})} /></div>
          <div className="pane" data-capture-tab="agent-university" hidden={!visible("agent-university")}><LearningUniversity course="agent-university" onOpenWorkspace={tab => dispatch({type:'SET_SIDEBAR_TAB',payload:tab})} /></div>
          <div className="pane" data-capture-tab="neural-network" hidden={!visible("neural-network")}><NeuralNetworkVisualizer /></div>
          <div className="pane" data-capture-tab="break-room" hidden={!visible("break-room")}><BreakRoom active={visible("break-room")} /></div>
          <div className="pane" data-capture-tab="image-editor" hidden={!visible("image-editor")}><ImageEditor /></div>
          <div className="pane image-library-pane" data-capture-tab="images" hidden={!visible("images")}>
            <div className="image-library-content" ref={setImageLibraryTarget} />
          </div>
          <div className="pane" data-capture-tab="review" hidden={!visible("review")}><ImageReview active={visible("review")} onOpenSource={handleLoadSession} /></div>
          <div className="pane" data-capture-tab="queue" hidden={!visible("queue")}>
            <PromptQueue onOpenDestination={openQueueDestination} />
          </div>
          <div className="pane" data-capture-tab="info-center" hidden={!visible("info-center")}>
            <InfoCenter onOpenWorkspace={tab => dispatch({ type: 'SET_SIDEBAR_TAB', payload: tab })} />
          </div>
          <div className="pane" data-capture-tab="dashboard" hidden={!visible("dashboard")}>
            <Dashboard active={visible("dashboard")} />
          </div>
          <div className="pane chat-pane" data-capture-tab="chats" hidden={!visible("chats")}>
            <ChatPaneProvider id="primary" dual={dualChat}>
            {dualChat && <div className="primary-chat-heading"><strong>Chat A · Main conversation</strong><small>Separate history · shared request queue</small></div>}
            <Header
              onSessionRenamed={handleSessionRenamed}
              onCompactMemory={handleCompactMemory}
            />
            <SettingsPanel />
            <div className="chat-conversation">
            <MessageList active={visible("chats")}
              onNewChat={handleCreateChat}
              onSessionSaved={handleSessionSaved}
            />
            <InputBar
              active={visible("chats")}
              onNewChat={handleCreateChat}
              onSessionSaved={handleSessionSaved}
              onOpenSession={handleLoadSession}
            />
            </div>
            </ChatPaneProvider>
          </div>
          <div className="pane second-chat-pane" data-capture-tab="second-chat" hidden={!secondaryVisible}>
            {(secondaryVisible || secondChatUsed) && <SecondChat active={secondaryVisible} dual={dualChat} primarySessionId={state.currentSessionId}
              targetSessionId={dualChat ? chatWorkspace.pin.sessionId : null}
              onSelection={sessionId => { if (dualChat && sessionId !== chatWorkspace.pin.sessionId) chatWorkspace.setPin({ kind: "chat", sessionId }); }}
              onSessionSaved={handleSessionSaved} />}
          </div>

          <div className="pane" data-capture-tab="library" hidden={!visible("library")}>
            <PromptIndex active={visible("library")} />
          </div>

          <div className="pane" data-capture-tab="generate" hidden={!visible("generate")}>
            <ImageStudio
              active={visible("generate")}
              openGeneration={queueGeneration}
              onNewChat={handleNewChat}
              onSessionSaved={handleSessionSaved}
            />
          </div>

          <div className="pane" data-capture-tab="lora" hidden={!visible("lora")}>
            <LoraStudio active={visible("lora")} />
          </div>

          <div className="pane" data-capture-tab="workflows" hidden={!visible("workflows")}>
            <ImageWorkflows active={visible("workflows")} />
          </div>

          <div className="pane" data-capture-tab="faces" hidden={!visible("faces")}>
            <FaceStudio active={visible("faces")} />
          </div>
          <div className="pane" data-capture-tab="characters" hidden={!visible("characters")}><CharacterCreator active={visible("characters")}/></div>
          <div className="pane" data-capture-tab="character-parts" hidden={!visible("character-parts")}>
            <CharacterStudio active={visible("character-parts")} openDataset={queueDataset} />
          </div>
          <div className="pane" data-capture-tab="chat-attachment" hidden={pinnedTab !== "chat-attachment"}>
            <ChatSideContent active={pinnedTab === "chat-attachment"} />
          </div>
      </AppLayout>
        <Toast />
        <EmojiPicker />
    </CharacterWorkspaceProvider>
    </ImageDestinationsProvider>
    </AnalyzeIterateProvider>
    </ImageGenerationProvider>
  );
}

export default function App() {
  const [reset, setReset] = useState(false);
  const [resetError, setResetError] = useState("");
  useEffect(() => {
    const cleared = () => flushSync(() => setReset(true));
    window.addEventListener("app-data-reset", cleared);
    const unsubscribe = window.workstationDesktop?.onResetResult?.(result => {
      if (result.ok) window.location.reload();
      else setResetError(result.error || "The backend could not restart.");
    });
    return () => { window.removeEventListener("app-data-reset", cleared); unsubscribe?.(); };
  }, []);
  if (reset) return <section className="dashboard"><h1>Updating app data</h1><p className="dashboard-note">Applying desktop settings and reopening the app…</p>{resetError && <><p role="alert">{resetError}</p><button onClick={() => { localStorage.setItem("app-reset-notice", resetError); window.location.reload(); }}>Return to Dashboard</button></>}</section>;
  return (
    <StoreProvider>
        <PromptQueueProvider><ImagePrivacyProvider><ChatWorkspaceProvider><DualChatProvider><AppInner /></DualChatProvider></ChatWorkspaceProvider></ImagePrivacyProvider></PromptQueueProvider>
    </StoreProvider>
  );
}
