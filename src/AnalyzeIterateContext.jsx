import {usePaneRequests} from './paneDialog';
import { createContext, useContext, useState } from "react";
import { useDispatch } from "./useStore";
import PromptIterationDialog from "./components/PromptIterationDialog";
import SceneIterationDialog from "./components/SceneIterationDialog";
import "./components/AnalyzeIterate.css";

const Context = createContext(null);
export function AnalyzeIterateProvider({ children }) {
  const [targets, open, close] = usePaneRequests(), dispatch = useDispatch();
  const [promptPreferences, setPromptPreferences] = useState({});
  return <Context.Provider value={{ prompts: () => open({kind: "prompts"}), image: image => open({kind: "image", image}) }}>
    {children}
    {targets.map(target => {
      const props = {owner: target.owner, onClose: () => close(target)};
      const key = target.owner?.dataset.captureTab || 'window';
      return target.kind === "prompts"
        ? <PromptIterationDialog key={key} {...props} preferences={promptPreferences} onPreferences={setPromptPreferences} />
        : <SceneIterationDialog key={key} {...props} image={target.image} onOpenScene={id => {
            dispatch({ sourceTab: target.owner?.dataset.captureTab, type: "OPEN_ITERATIVE_SCENE", payload: id });
            close(target);
          }} />;
    })}
  </Context.Provider>;
}
export function useAnalyzeIterate() { return useContext(Context); }
