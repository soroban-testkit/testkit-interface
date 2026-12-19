import { render, screen, fireEvent } from "@testing-library/react";
import App from "./App";

describe("Distraction-free command view", () => {
  it("toggles focused view, dismisses on Escape, and restores focus", () => {
    render(<App />);
    const toggle = screen.getByRole("button", { name: /Focus view/i });
    const initialCommand = screen.getByTestId("command-output").textContent;

    toggle.focus();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("command-output").textContent).toBe(initialCommand);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(document.activeElement).toBe(toggle);
  });
});
