import { createContext, useContext, useReducer, useRef, useCallback, useLayoutEffect } from "react";
import { applyAppearance, defaultAppearance, normalizeAppearance } from "./appearance";
import './appearance.css';
import { defaultRoleplayConfig, mergeRoleplayConfig,roleplayFromCharacter } from "./roleplayPrompt";
import { defaultImageSettings, defaultVoiceOutput, normalizeVoiceOutput, defaultSoundOutput, normalizeSoundOutput, loadPreferences } from "./preferences";
import {audioOutput} from './audioOutput';
import {defaultMixerSettings, normalizeMixerSettings} from './mixerSettings';
import { loadStartupNavigation } from "./navigation";
import { orderModels } from "./modelOrder";
import { CHAT_WIDTH, normalizeChatWidth } from './chatLayout';

import { normalizeResponseLength, validResponseLength } from './responseBudget';
import { imageProfileSettings } from "./imageProfiles";
import { activateModelProfile, rememberModelProfile, modelProfileFields, modelProfileKey, normalizeModelProfile } from './modelProfiles';

const StoreContext = createContext(null);
const DispatchContext = createContext(null);
const RefsContext = createContext(null);

const initialState = {
  // Connection
  connected: false,
  // Dependency readiness (Ollama, models, embeddings, knowledge base).
  serviceStatus: null,
  modelsError: null,

  // Models
  models: [],
  selectedModel: "",
  summaryModel: "",

  // Session
  currentSessionId: null,
  sessionRevision: null,
  conversationHistory: [],
  sessionTitle: "New Chat",
  memorySummary: "",
  summarizedMessageCount: 0,
  scrollTargetMessageId: "",
  chatDraftVersion: 0,

  // Sidebar
  activeSidebarTab: "chats",
  sessions: [],
  sessionImages: [],
  kbDocuments: [],
  indexEntryTarget: null,
  knowledgeNodeTarget: null,

  // Generation
  isGenerating: false,

  // Knowledge Base
  useKnowledgeBase: false,
  knowledgeDocIds: null,
  knowledgeMode: "off",

  // Settings
  appearance: defaultAppearance,
  chatWidth: CHAT_WIDTH.default,
  settingsOpen: false,
  slidersOpen: false,
  activeProfile: "balanced",
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  repeatPenalty: 1.1,
  numPredict: 1024,
  responseLength: 1024,
  systemPrompt: "",
  responseStyle: "default",
  roleplayOpen: false,
  roleplay: defaultRoleplayConfig,
  imageSettings: defaultImageSettings,
  voiceOutput: defaultVoiceOutput,
  soundOutput: defaultSoundOutput,
  soundMixer: defaultMixerSettings,
  customProfiles: [],
  activeCustomProfileId: "",
  activeLoraProjectId: "",
  sceneToOpen: null,

  // Toast
  toast: null, // { message, type }
};

function createInitialState() {
  const preferences = loadPreferences();
  const navigation = loadStartupNavigation(preferences.startupBehavior);
  const scope = preferences.knowledgeScopes?.[navigation.sessionId] || preferences.knowledgeScopes?.draft || { mode: "off", ids: [] };
  return {
    ...initialState,
    ...preferences,
    activeSidebarTab: navigation.tab,
    startupNavigation: navigation,
    useKnowledgeBase: scope.mode !== "off",
    knowledgeMode: scope.mode,
    knowledgeDocIds: scope.mode === "selected" ? scope.ids : null,
    roleplay: mergeRoleplayConfig(preferences.roleplay),
  };
}

const profiles = {
  balanced: {
    label: "Balanced",
    systemPrompt: "",
    temperature: 0.7,
    topP: 0.9,
    topK: 40,
    repeatPenalty: 1.1,
    numPredict: 2048,
  },
  precise: {
    label: "Precise",
    systemPrompt:
      "You are a precise, factual assistant. Be concise and accurate. Avoid speculation. When making factual claims, cite sources if possible. Do not cite sources for creative writing, fiction, or hypothetical scenarios. If unsure, say so.",
    temperature: 0.2,
    topP: 0.8,
    topK: 20,
    repeatPenalty: 1.15,
    numPredict: 2048,
  },
  creative: {
    label: "Creative",
    systemPrompt:
      "You are a creative and expressive assistant. Think outside the box. Use vivid language, metaphors, and explore ideas freely. Be imaginative and bold. Never cite sources in creative writing \u2014 just tell the story or express the idea naturally.",
    temperature: 0.95,
    topP: 0.95,
    topK: 60,
    repeatPenalty: 1.05,
    numPredict: 4096,
  },
  coding: {
    label: "Coding",
    systemPrompt:
      "You are a technical coding assistant. Write clean, well-commented code. Explain your reasoning step by step. Use best practices. When showing code, always specify the language. Be precise with syntax.",
    temperature: 0.2,
    topP: 0.85,
    topK: 30,
    repeatPenalty: 1.1,
    numPredict: 4096,
  },
};

export function reducer(state, action) {
  let next = reduceState(state, action);
  if (next === state) return state;
  const model = next.models?.find(item => item.name === next.selectedModel);
  if (next.summarizedMessageCount !== state.summarizedMessageCount) next = { ...next, contextRestoreRequested: false };
  if (next.selectedModel !== state.selectedModel || (model && (modelProfileKey(model) !== next.activeModelProfileKey || action.type === 'SET_MODELS'))) {
    return activateModelProfile({ ...next, contextRestoreRequested: next.selectedModel !== state.selectedModel || next.contextRestoreRequested });
  }
  if (action.type === 'RESET_MODEL_PROFILE') return activateModelProfile({ ...next,
    modelProfiles: Object.fromEntries(Object.entries(next.modelProfiles || {}).filter(([key]) => key !== next.activeModelProfileKey)) });
  if (modelProfileFields.some(field => next[field] !== state[field])) return rememberModelProfile({ ...next,
    contextRestoreRequested: next.contextWindow > state.contextWindow || next.contextRestoreRequested });
  return next;
}

function reduceState(state, action) {
  // A handoff to an already visible tool delivers its payload in place.
  const destination = tab => action.pinnedTab === tab ? state.activeSidebarTab : tab;
  switch (action.type) {
    case "OPEN_IMAGE_WORKFLOW":
      return { ...state, activeSidebarTab: destination("workflows"), workflowToOpen: action.payload };
    case "IMAGE_WORKFLOW_OPENED":
      return { ...state, workflowToOpen: null };
    case "OPEN_ITERATIVE_SCENE":
      return { ...state, activeSidebarTab: destination("workflows"), sceneToOpen: action.payload };
    case "ITERATIVE_SCENE_OPENED":
      return state.sceneToOpen === action.payload ? { ...state, sceneToOpen: null } : state;
    case "SET_CONNECTED":
      return { ...state, connected: action.payload };

    case "SET_MODELS":
      return { ...state, models: orderModels(action.payload, state.modelOrder) };
    case "SET_MODEL_ORDER":
      return { ...state, modelOrder: action.payload, models: orderModels(state.models, action.payload) };

    case "SET_SERVICE_STATUS":
      return { ...state, serviceStatus: action.payload };

    case "SET_MODELS_ERROR":
      return { ...state, modelsError: action.payload || null };

    case "SET_SELECTED_MODEL":
      return ({ ...state, selectedModel: action.payload });
    case 'RESET_MODEL_PROFILE':
      return { ...state };
    case 'APPLY_MODEL_SETTINGS': {
      const model=state.models.find(item=>item.name===state.selectedModel);
      if(!model||action.modelKey!==modelProfileKey(model))return state;
      const changes=Object.fromEntries(modelProfileFields.filter(key=>Object.hasOwn(action.payload||{},key)).map(key=>[key,action.payload[key]]));
      const profile=normalizeModelProfile(model,{...state,...changes});
      return {...state,...profile,numPredict:profile.responseLength,activeProfile:'',activeCustomProfileId:''};
    }
    case "SET_STARTUP_BEHAVIOR":
      return { ...state, startupBehavior: action.payload === "resume" ? "resume" : "new" };

    case "START_NEW_CHAT": {
      const scope = state.knowledgeScopes?.draft || { mode: "off", ids: [] };
      return { ...state, activeSidebarTab: destination("chats"), currentSessionId: null, sessionRevision: null,
        conversationHistory: [], sessionTitle: "New Chat", memorySummary: "", summarizedMessageCount: 0,
        scrollTargetMessageId: "", chatDraftVersion: (state.chatDraftVersion || 0) + 1,
        knowledgeMode: scope.mode, knowledgeDocIds: scope.mode === "selected" ? scope.ids : null,
        useKnowledgeBase: scope.mode !== "off" };
    }
    case "SET_SESSION": {
      const {
        id,
        messages,
        title,
        memorySummary = "",
        summarizedMessageCount = 0,
        revision = null,
        selectedModel = state.selectedModel,
      } = action.payload;
      const scopes = state.knowledgeScopes || {};
      const scope = scopes[id] || (!state.currentSessionId ? scopes.draft : null) || { mode: "off", ids: [] };
      return {
        ...state,
        currentSessionId: id,
        selectedModel,
        sessionRevision: revision,
        conversationHistory: messages,
        sessionTitle: title,
        memorySummary,
        summarizedMessageCount,
        scrollTargetMessageId: "",
        knowledgeScopes: id && !scopes[id] ? { ...scopes, [id]: scope, draft: undefined } : scopes,
        knowledgeMode: scope.mode,
        knowledgeDocIds: scope.mode === "selected" ? scope.ids : null,
        useKnowledgeBase: scope.mode !== "off",
      };
    }
    case "SET_KNOWLEDGE_SCOPE": {
      const scope = action.payload;
      return { ...state, knowledgeMode: scope.mode, useKnowledgeBase: scope.mode !== "off",
        knowledgeDocIds: scope.mode === "selected" ? scope.ids : null,
        knowledgeScopes: { ...state.knowledgeScopes, [state.currentSessionId || "draft"]: scope } };
    }

    case "SET_MEMORY":
      return {
        ...state,
        memorySummary: action.payload.memorySummary,
        summarizedMessageCount: action.payload.summarizedMessageCount,
      };

    case "SESSION_METADATA_SAVED": {
      const saved = action.payload;
      if (state.currentSessionId !== saved.id) return state;
      if (action.expectedRevision !== undefined && state.sessionRevision !== action.expectedRevision) return state;
      // A rename can succeed over newer server history. Do not copy that
      // response's summary/revision onto an older local history (or vice versa).
      if (action.expectedRevision === undefined && state.sessionRevision !== saved.previous_revision)
        return { ...state, sessionTitle: saved.title };
      return { ...state, sessionTitle: saved.title, sessionRevision: saved.revision,
        memorySummary: saved.memory_summary || "", summarizedMessageCount: saved.summarized_message_count || 0 };
    }

    case "MESSAGE_PIN_SAVED": {
      const saved = action.payload;
      if (state.currentSessionId !== saved.id) return state;
      return { ...state, conversationHistory: state.conversationHistory.map(message =>
        message.id === saved.message_id ? { ...message, pinned: saved.pinned } : message),
        sessionRevision: state.sessionRevision === saved.previous_revision ? saved.revision : state.sessionRevision };
    }

    case "CHECKLIST_ITEM_SAVED": {
      const saved = action.payload;
      if (state.currentSessionId !== saved.id) return state;
      const message = state.conversationHistory.find(item => item.id === saved.message_id);
      if (!message || message.content !== action.expectedContent) return state;
      const next = { ...state, conversationHistory: state.conversationHistory.map(item =>
        item.id === saved.message_id ? { ...item, content: saved.content,
          ...(Array.isArray(saved.checklist_history) ? { checklist_history: saved.checklist_history } : {}),
          ...(saved.checklist_editable ? { checklist_editable: true } : {}) } : item) };
      // A narrow response cannot certify other history that arrived out of order.
      if (state.sessionRevision === saved.previous_revision) {
        next.sessionRevision = saved.revision;
        next.memorySummary = saved.memory_summary || "";
        next.summarizedMessageCount = saved.summarized_message_count || 0;
      }
      return next;
    }

    case "SET_SESSION_TITLE":
      return { ...state, sessionTitle: action.payload };

    case "PUSH_MESSAGE":
      return {
        ...state,
        conversationHistory: [...state.conversationHistory, action.payload],
      };

    case "UPDATE_STREAMING_MESSAGE": {
      if (state.currentSessionId !== action.sessionId) return state;
      if (!state.conversationHistory.some(message => message.id === action.messageId)) return state;
      return { ...state, conversationHistory: state.conversationHistory.map(message =>
        message.id === action.messageId ? { ...message, content: action.content } : message) };
    }

    case "SET_SCROLL_TARGET":
      return { ...state, scrollTargetMessageId: action.payload || "" };

    case "CLEAR_SCROLL_TARGET":
      return { ...state, scrollTargetMessageId: "" };

    case "SET_SIDEBAR_TAB":
      if (action.payload === "generate" && action.seed !== undefined)
        return {...state, activeSidebarTab:destination("generate"), imageSettings:{...state.imageSettings, seed:action.seed}};
      return action.pinnedTab === action.payload ? state : { ...state, activeSidebarTab: action.payload };

    case "OPEN_INDEX_ENTRY":
      return { ...state, activeSidebarTab: destination("library"), indexEntryTarget: { id: action.payload } };
    case "CLEAR_INDEX_ENTRY_TARGET":
      return { ...state, indexEntryTarget: null };
    case "OPEN_KNOWLEDGE_NODE":
      return { ...state, activeSidebarTab: destination("knowledge"), knowledgeNodeTarget: { id: action.payload } };
    case "CLEAR_KNOWLEDGE_NODE_TARGET":
      return { ...state, knowledgeNodeTarget: null };

    case "SET_ACTIVE_LORA_PROJECT":
      return { ...state, activeLoraProjectId: action.payload || "" };

    case "SET_SESSIONS":
      return { ...state, sessions: action.payload };

    case "SESSION_TITLE_UPDATED": {
      const { id, title } = action.payload;
      return { ...state, sessions: state.sessions.map(item => item.id === id ? { ...item, title } : item),
        sessionImages: state.sessionImages.map(item => item.session_id === id ? { ...item, session_title: title } : item) };
    }

    case "SET_SESSION_IMAGES":
      return { ...state, sessionImages: action.payload };

    case "SET_KB_DOCUMENTS":
      return { ...state, kbDocuments: action.payload };

    case "SET_GENERATING":
      return { ...state, isGenerating: action.payload };

    case "TOGGLE_KNOWLEDGE_BASE":
      return { ...state, useKnowledgeBase: !state.useKnowledgeBase };

    case "SET_SETTINGS_OPEN":
      return { ...state, settingsOpen: action.payload };

    case "TOGGLE_SLIDERS":
      return { ...state, slidersOpen: !state.slidersOpen };

    case "APPLY_PROFILE": {
      const profile = profiles[action.payload];
      if (!profile) return state;
      const numPredict = profile.numPredict;
      return {
        ...state,
        activeProfile: action.payload,
        activeCustomProfileId: "",
        temperature: profile.temperature,
        topP: profile.topP,
        topK: profile.topK,
        repeatPenalty: profile.repeatPenalty,
        numPredict: numPredict,
        responseLength: numPredict,
        systemPrompt: profile.systemPrompt,
      };
    }

    case "SET_PARAM": {
      if (["numPredict", "responseLength"].includes(action.key)) {
        if (!validResponseLength(action.value)) return state;
        const value = normalizeResponseLength(action.value);
        return { ...state, responseLength: value, numPredict: value, activeProfile: "" };
      }
      return { ...state, [action.key]: action.value,
        ...(["temperature", "topP", "topK", "repeatPenalty", "systemPrompt"].includes(action.key) ? { activeProfile: "" } : {}) };
    }

    case "SET_VOICE_OUTPUT":
      return { ...state, voiceOutput: normalizeVoiceOutput({ ...state.voiceOutput, ...action.payload }) };

    case "SET_SOUND_OUTPUT":
      return { ...state, soundOutput: normalizeSoundOutput({ ...state.soundOutput, ...action.payload }) };

    case "SET_SOUND_MIXER":
      return { ...state, soundMixer: normalizeMixerSettings(action.payload) };

    case "SET_IMAGE_SETTINGS":
      return ({
        ...state,
        imageSettings: { ...state.imageSettings, ...action.payload },
      });

    case "CLEAR_UNAVAILABLE_IMAGE_LORA":
      // Ignore stale catalog results, and detach rather than autosaving this
      // runtime repair over a reusable profile's original adapter selection.
      if (state.imageSettings.modelId !== action.payload.modelId || state.imageSettings.loraId !== action.payload.loraId) return state;
      return { ...state, imageSettings: { ...state.imageSettings, loraId: "" }, activeCustomProfileId: "" };

    case "RESET_IMAGE_SETTINGS":
      // Detach the active preset without autosaving blank settings over it.
      return {
        ...state,
        imageSettings: { ...defaultImageSettings },
        activeProfile: "",
        activeCustomProfileId: "",
      };

    case "CREATE_CUSTOM_PROFILE": {
      const { id, name } = action.payload;
      const profile = {
        id,
        name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        imageSettings: imageProfileSettings(state.imageSettings),
        version: 2,
      };

      return {
        ...state,
        activeCustomProfileId: id,
        customProfiles: [...state.customProfiles, profile],
      };
    }

    case "APPLY_CUSTOM_PROFILE": {
      const profile = state.customProfiles.find((entry) => entry.id === action.payload);
      if (!profile) return { ...state, activeCustomProfileId: "" };
      return {
        ...state,
        imageSettings: { ...state.imageSettings, ...imageProfileSettings(profile.imageSettings) },
        activeCustomProfileId: profile.id,
      };
    }

    case "UPDATE_CUSTOM_PROFILE":
      return { ...state, customProfiles: state.customProfiles.map(profile =>
        profile.id === state.activeCustomProfileId
          ? { ...profile, version: 2, imageSettings: imageProfileSettings(state.imageSettings),
              legacySettings: profile.version === 2 ? profile.legacySettings : { imageSettings: profile.imageSettings, chatSettings: profile.chatSettings },
              updatedAt: new Date().toISOString() }
          : profile) };

    case "RENAME_CUSTOM_PROFILE":
      return {
        ...state,
        customProfiles: state.customProfiles.map((profile) =>
          profile.id === action.payload.id
            ? { ...profile, name: action.payload.name, updatedAt: new Date().toISOString() }
            : profile
        ),
      };

    case "DELETE_CUSTOM_PROFILES":
    case "DELETE_CUSTOM_PROFILE": {
      const removed = new Set(action.type === "DELETE_CUSTOM_PROFILES" ? action.payload : [action.payload]);
      return {
        ...state,
        activeCustomProfileId:
          removed.has(state.activeCustomProfileId) ? "" : state.activeCustomProfileId,
        customProfiles: state.customProfiles.filter((profile) => !removed.has(profile.id)),
      };
    }

    case "TOGGLE_ROLEPLAY_OPEN":
      return { ...state, roleplayOpen: !state.roleplayOpen };

    case "SET_ROLEPLAY":
      return ({
        ...state,
        roleplay: mergeRoleplayConfig(action.payload),
      });

    case "LOAD_ROLEPLAY_CHARACTER":
      return {...state,activeCustomProfileId:'',roleplay:roleplayFromCharacter(action.payload,state.roleplay)};

    case "SET_ROLEPLAY_FIELD":
      return ({
        ...state,
        roleplay: {
          ...state.roleplay,
          [action.key]: action.value,
          source:state.roleplay.source && !['enabled','includeGeneralPrompt','includeResponseStyle','useDurableMemory'].includes(action.key)
            ? {...state.roleplay.source,edited:true} : state.roleplay.source,
        },
      });

    case "RESET_ROLEPLAY":
      return {
        ...state,
        roleplay: defaultRoleplayConfig,
      };

    case "APPLY_LOOK": {
      const appearance = normalizeAppearance(action.payload);
      if (JSON.stringify(appearance) === JSON.stringify(state.appearance)) return state;
      return { ...state, appearance, previousLook: state.appearance };
    }
    case "UNDO_LOOK":
      return state.previousLook ? { ...state, appearance: state.previousLook, previousLook: null } : state;
    case "SET_APPEARANCE":
      return { ...state, previousLook: null, appearance: normalizeAppearance({ ...state.appearance, ...action.payload }) };

    case "SET_CHAT_WIDTH":
      return { ...state, chatWidth: normalizeChatWidth(action.payload) };

    case "RESET_APPEARANCE":
      return { ...state, previousLook: null, appearance: { ...defaultAppearance } };

    case "RESET_PREFERENCES":
      return {
        ...state,
        ...createInitialState(),
        connected: state.connected,
        models: state.models,
        currentSessionId: state.currentSessionId,
        conversationHistory: state.conversationHistory,
        sessionTitle: state.sessionTitle,
        memorySummary: state.memorySummary,
        summarizedMessageCount: state.summarizedMessageCount,
        sessions: state.sessions,
        sessionImages: state.sessionImages,
        kbDocuments: state.kbDocuments,
        toast: state.toast,
      };

    case "SET_RESPONSE_LENGTH": {
      if (!validResponseLength(action.payload)) return state;
      const val = normalizeResponseLength(action.payload);
      return { ...state, responseLength: val, numPredict: val, activeProfile: "" };
    }

    case "SHOW_TOAST":
      return { ...state, toast: action.payload };

    case "HIDE_TOAST":
      return { ...state, toast: null };

    default:
      return state;
  }
}

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  useLayoutEffect(() => { applyAppearance(state.appearance); }, [state.appearance]);
  useLayoutEffect(() => {audioOutput.configure(state.soundOutput);},[state.soundOutput]);
  useLayoutEffect(() => {audioOutput.mixer.configure(state.soundMixer);},[state.soundMixer]);
  useLayoutEffect(() => {
    const stopDevices=audioOutput.listen();
    const stopPlayers=audioOutput.bindDocument(document,payload=>dispatch({type:'SET_SOUND_OUTPUT',payload}));
    return ()=>{stopDevices();stopPlayers();audioOutput.stopTest();};
  },[]);
  // Refs for things that need to survive across renders without causing re-renders
  const refs = useRef({
    abortController: null,
    generationRequestId: null,
    stopRequested: false,
    imageAbortController: null,
    imageGenerationRequestId: null,
    imageResetUi: null,
  });

  // Read the current pair when the request arrives, including after an async
  // file read. Explicit sidebar and dock selections always change the primary.
  const dispatchToWorkspace = useCallback(action => {
    const destination = workspaceDestination(action);
    const route = refs.current.routeWorkspace;
    const next = destination && route ? route(action, destination) : action;
    if (next) dispatch(next);
  }, []);

  return (
    <StoreContext.Provider value={state}>
      <DispatchContext.Provider value={dispatchToWorkspace}>
        <RefsContext.Provider value={refs.current}>
          {children}
        </RefsContext.Provider>
      </DispatchContext.Provider>
    </StoreContext.Provider>
  );
}

// A second chat owns its conversation, draft, request refs, and settings.
// Connection/catalog data and application navigation remain shared.
export function ChatStoreProvider({ children }) {
  const parent = useStore(), parentDispatch = useDispatch();
  const [local, localDispatch] = useReducer(reducer, null, () => activateModelProfile({ ...createInitialState(), models: parent.models,
    modelProfiles: (() => { try { return JSON.parse(localStorage.getItem('local-ai-workstation-secondary-model-profiles-v1')) || parent.modelProfiles || {}; } catch { return parent.modelProfiles || {}; } })(),
    selectedModel: parent.selectedModel, activeSidebarTab: "chats", currentSessionId: null,
    conversationHistory: [], sessionTitle: "New Chat", memorySummary: "", summarizedMessageCount: 0 }));
  useLayoutEffect(() => { localDispatch({ type: 'SET_MODELS', payload: parent.models }); }, [parent.models]);
  useLayoutEffect(() => { try { localStorage.setItem('local-ai-workstation-secondary-model-profiles-v1', JSON.stringify(local.modelProfiles || {})); } catch { /* In-memory profiles still work. */ } }, [local.modelProfiles]);
  const dispatch = useCallback(action => {
    if(action.type === 'RESET_PREFERENCES') {
      parentDispatch({type:'SET_SOUND_OUTPUT',payload:defaultSoundOutput});
      parentDispatch({type:'SET_SOUND_MIXER',payload:defaultMixerSettings});
      parentDispatch({type:'SET_CHAT_WIDTH',payload:CHAT_WIDTH.default});
      localDispatch(action);return;
    }
    if (["SHOW_TOAST", "SET_SESSIONS", "SESSION_TITLE_UPDATED", "SET_SESSION_IMAGES", "SET_KB_DOCUMENTS", "OPEN_INDEX_ENTRY", "OPEN_KNOWLEDGE_NODE",
      "OPEN_IMAGE_WORKFLOW", "OPEN_ITERATIVE_SCENE", "SET_ACTIVE_LORA_PROJECT", "SET_APPEARANCE", "RESET_APPEARANCE", "APPLY_LOOK", "UNDO_LOOK", "SET_CHAT_WIDTH", "SET_STARTUP_BEHAVIOR", "SET_SOUND_OUTPUT", "SET_SOUND_MIXER"].includes(action.type)
      || action.type === "SET_SIDEBAR_TAB") parentDispatch(action);
    else localDispatch(action);
  }, [parentDispatch]);
  const refs = useRef({ abortController: null, generationRequestId: null, stopRequested: false });
  const state = { ...local, connected: parent.connected, serviceStatus: parent.serviceStatus,
    modelsError: parent.modelsError, models: orderModels(parent.models, local.modelOrder),
    sessions: parent.sessions, kbDocuments: parent.kbDocuments, sessionImages: parent.sessionImages,
    appearance: parent.appearance, chatWidth: parent.chatWidth, soundOutput: parent.soundOutput, soundMixer: parent.soundMixer, startupBehavior: parent.startupBehavior, activeSidebarTab: parent.activeSidebarTab };
  return <StoreContext.Provider value={state}><DispatchContext.Provider value={dispatch}>
    <RefsContext.Provider value={refs.current}>{children}</RefsContext.Provider>
  </DispatchContext.Provider></StoreContext.Provider>;
}

export function useStore() {
  return useContext(StoreContext);
}

function workspaceDestination(action) {
  switch (action.type) {
    case "SET_SIDEBAR_TAB": return action.payload;
    case "OPEN_IMAGE_WORKFLOW":
    case "OPEN_ITERATIVE_SCENE": return "workflows";
    case "OPEN_INDEX_ENTRY": return "library";
    case "OPEN_KNOWLEDGE_NODE": return "knowledge";
    case "START_NEW_CHAT": return "chats";
  }
}

// Capture the source in the dispatch function so a delayed handoff follows
// its own pane even if focus moved during an import or API call.
export function PaneDispatch({tab, children}) {
  const dispatch = useDispatch();
  const send = useCallback(action => dispatch(workspaceDestination(action) ? {sourceTab: tab, ...action} : action), [dispatch, tab]);
  return <DispatchContext.Provider value={dispatch && send}>{children}</DispatchContext.Provider>;
}

export function useDispatch() {
  return useContext(DispatchContext);
}

export function useRefs() {
  return useContext(RefsContext);
}

export { profiles };
