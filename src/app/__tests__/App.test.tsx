import { vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import App, { enqueueSnack, SnackbarMessage } from "../../App";
import { __resetAuthForTests } from "../auth";
import { strings } from "../strings";

vi.mock("../transferQueue", () => {
  return {
    TransferQueueProvider: ({ children }: { children: JSX.Element }) => children,
    useTransferQueue: () => [],
    useTransferQueueActions: () => ({}),
    useTransferQueueGlobalPaused: () => false,
    useUploadEnqueue: () => vi.fn(),
  };
});


vi.mock("../../Main", () => ({
  __esModule: true,
  default: () => <div>main-stub</div>,
}));


vi.mock("../../LoginDialog", () => ({
  __esModule: true,
  default: () => <div>login-stub</div>,
}));

vi.mock("../../TransferManager", () => ({
  __esModule: true,
  default: () => null,
}));


beforeEach(() => {  localStorage.clear();
  __resetAuthForTests();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("enqueueSnack", () => {
  const error: SnackbarMessage = { key: 1, message: "e", severity: "error" };
  const ok: SnackbarMessage = { key: 2, message: "ok", severity: "success" };

  test("errors append; success jumps to front and drops non-errors", () => {
    expect(enqueueSnack([], error)).toEqual([error]);
    expect(enqueueSnack([error], ok)).toEqual([ok, error]);
    expect(enqueueSnack([ok], error)).toEqual([ok, error]);
  });
});

describe("App", () => {
  test("renders header and main stub", async () => {
    render(<App />);
    expect(screen.getByText("main-stub")).toBeInTheDocument();
    expect(await screen.findByText("login-stub")).toBeInTheDocument();
    expect(screen.getByLabelText(strings.searchShortcutHint)).toBeInTheDocument();
  });

  test("slash focuses search when not typing", async () => {
    render(<App />);
    await screen.findByText("login-stub");
    const input = screen.getByLabelText(strings.searchShortcutHint) as HTMLInputElement;
    fireEvent.keyDown(window, { key: "/", target: document.body });
    expect(document.activeElement).toBe(input);
  });

});
