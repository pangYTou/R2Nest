import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { subscribeSessionCleared } from "./sessionEvents";

export type ClipboardMode = "copy" | "cut";

export interface ClipboardState {
  mode: ClipboardMode;
  keys: string[];
}

interface ClipboardContextValue {
  clipboard: ClipboardState | null;
  copy: (keys: string[]) => void;
  cut: (keys: string[]) => void;
  clear: () => void;
}

const ClipboardContext = createContext<ClipboardContextValue>({
  clipboard: null,
  copy: () => {},
  cut: () => {},
  clear: () => {},
});

export function useClipboard() {
  return useContext(ClipboardContext);
}

export function ClipboardProvider({ children }: { children: React.ReactNode }) {
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);

  const copy = useCallback(
    (keys: string[]) => setClipboard({ mode: "copy", keys }),
    []
  );
  const cut = useCallback(
    (keys: string[]) => setClipboard({ mode: "cut", keys }),
    []
  );
  const clear = useCallback(() => setClipboard(null), []);

  // 退出登录清空剪贴板：既避免把上一个账号的文件键带进下一个账号，
  // 也避免"剪切"状态在重新登录后仍然残留。
  useEffect(() => subscribeSessionCleared(() => setClipboard(null)), []);

  const value = useMemo(
    () => ({ clipboard, copy, cut, clear }),
    [clipboard, copy, cut, clear]
  );

  return (
    <ClipboardContext.Provider value={value}>
      {children}
    </ClipboardContext.Provider>
  );
}
