import { vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import App from "../../App";
import { clearCredentials, setApiBase, setCredentials } from "../auth";
import { strings } from "../strings";

vi.mock("../features", async () => ({
  ...(await vi.importActual("../features")),
  FeaturesProvider: ({ children }: { children: JSX.Element }) => children,
}));
vi.mock("../transferQueue", () => ({
  TransferQueueProvider: ({ children }: { children: JSX.Element }) => children,
  useTransferQueue: () => [],
}));
vi.mock("../../Main", () => ({
  default: ({ route }: { route: { kind: string; path?: string } }) => (
    <div data-testid="route">
      {route.kind}:{route.path}
    </div>
  ),
}));
vi.mock("../../TransferManager", () => ({ default: () => null }));
vi.mock("../../LoginDialog", () => ({ default: () => null }));
beforeEach(() => {
  localStorage.clear();
  setApiBase("");
  setCredentials({ username: "alice", password: "demo" });
  window.location.hash = "";
});
afterEach(() => {
  clearCredentials();
});
test("drawer navigates and clears search", async () => {
  render(<App />);
  fireEvent.change(screen.getByLabelText(strings.searchShortcutHint), {
    target: { value: "query" },
  });
  fireEvent.click(
    await screen.findByRole("button", {
      name: strings.navigation,
      exact: true,
    }),
  );
  fireEvent.click(
    within(screen.getByRole("navigation")).getByText(strings.shares),
  );
  await waitFor(() =>
    expect(screen.getByTestId("route")).toHaveTextContent("shares:"),
  );
  expect(screen.getByLabelText(strings.searchShortcutHint)).toHaveValue("");
});
