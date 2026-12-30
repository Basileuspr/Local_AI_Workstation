import {dialogPane, usePaneRequests} from './paneDialog';
import { createContext, useContext, useRef, useState } from "react";
import { useDispatch } from "./useStore";
import { useImagePrivacy } from "./ImagePrivacy";
import { localImageUrl } from "./chatImages";
import { sourceFor } from "./imageLibraryApi";
import * as workflows from "./imageWorkflowApi";
import * as library from "./imageLibraryApi";
import FileImagesDialog from "./components/ImageFolderTools";
import { useImageGeneration } from './ImageGenerationContext';
import { readReferenceImage } from './generationReference';

const Context = createContext(null);
export const useImageDestinations = () => useContext(Context);

export function ImageDestinationsProvider({ children }) {
  const generation = useImageGeneration();
  const dispatch = useDispatch(), privacy = useImagePrivacy(), currentPrivacy = useRef(privacy);
  currentPrivacy.current = privacy;
  const [editorInput, setEditorInput] = useState(null);
  const [gifInput, setGifInput] = useState(null);
  function requireVisible(owner) {
    if (owner?.hidden || owner?.isConnected === false) throw Error("The source pane was closed. Open the image again.");
  }
  function openGifMaker({ images = [], files = [] } = {}, owner = dialogPane()) {
    requireVisible(owner);
    if (images.length || files.length) setGifInput({ id: crypto.randomUUID(), images, files });
    dispatch({ sourceTab: owner?.dataset.captureTab, type: "SET_SIDEBAR_TAB", payload: "gif-maker" });
  }
  const [filings, startFiling, closeFiling] = usePaneRequests();
  const pending = useRef(new Set());
  async function readImage(image) {
      const url = localImageUrl(image.url);
      if (!url) throw new Error("Import this image into the app first.");
      const response = await fetch(url);
      if (!response.ok) throw new Error("This image is unavailable or locked.");
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw new Error("Choose a supported image.");
      // Registered API routes have already checked vault access on the server.
      // Inline images still need a content hash before crossing workspaces.
      if (/^https?:/.test(url)) {
        if (!currentPrivacy.current.ready) throw new Error('Checking image access. Try again shortly.');
        return new File([blob], image.name || 'Image.png', { type: blob.type });
      }
      const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()))].map(v => v.toString(16).padStart(2, "0")).join("");
      if (!currentPrivacy.current.ready || currentPrivacy.current.hashes.includes(digest)) throw new Error("Unlock this image before using it elsewhere.");
      return new File([blob], image.name || "Chat image.png", { type: blob.type });
  }
  async function take(image, destination, images = [image], owner = dialogPane()) {
    requireVisible(owner);
    if (pending.current.has(owner)) throw new Error("Wait for the current image to open.");
    pending.current.add(owner);
    try {
      if (destination === "folder" || destination === "new-folder") {
        const data = await library.list();
        const owned = image.managed || image.library || image.session_id || image.run;
        startFiling({ images: [owned ? image : { ...image, file: await readImage(image) }], folders: data.folders, createNew: destination === "new-folder" }, owner);
        return;
      }
      if (destination === 'workflow' && (image.session_id || image.library || image.run)) {
        const workflow = await workflows.importSource(await workflows.create(), sourceFor(image));
        dispatch({ sourceTab: owner?.dataset.captureTab, type: "OPEN_IMAGE_WORKFLOW", payload: workflow.id });
        return;
      }
      const file = await readImage(image);
      requireVisible(owner);
      if (destination === "generate") {
        if (!generation) throw new Error('Generate is not available in this view.');
        const reference = await readReferenceImage(file);
        requireVisible(owner);
        generation.setReferenceImage(reference);
        dispatch({ sourceTab: owner?.dataset.captureTab, type: "SET_SIDEBAR_TAB", payload: "generate", generationMode: "images" });
      } else if (destination === "gif") {
        openGifMaker({ files: [file] }, owner);
      } else if (destination === "editor") {
        setEditorInput({ file, image, images, id: crypto.randomUUID() });
        dispatch({ sourceTab: owner?.dataset.captureTab, type: "SET_SIDEBAR_TAB", payload: "image-editor" });
      } else if (destination === "chat-edit") {
        const detail = { image, sessionId: image.chat_session_id || image.session_id };
        window.dispatchEvent(new CustomEvent("focus-chat-edit", {detail}));
      } else {
        let workflow = await workflows.create();
        if (image.session_id || image.library || image.run) workflow = await workflows.importSource(workflow, sourceFor(image));
        else workflow = await workflows.upload(workflow, file);
        dispatch({ sourceTab: owner?.dataset.captureTab, type: "OPEN_IMAGE_WORKFLOW", payload: workflow.id });
      }
    } finally { pending.current.delete(owner); }
  }
  return <Context.Provider value={{ take, readImage, openGifMaker, gifInput, editorInput, consumed: id => setEditorInput(value => value?.id === id ? null : value) }}>
    {children}
    {filings.map(item => <FileImagesDialog key={item.owner?.dataset.captureTab || 'window'} {...item} onClose={() => closeFiling(item)} />)}
  </Context.Provider>;
}
