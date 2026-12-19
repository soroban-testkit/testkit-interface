import { render, screen, fireEvent } from "@testing-library/react";
import App from "./App";

describe("Readable proportional guide font", () => {
  it("toggles proportional guide font without altering generated command", () => {
    render(<App />);
    const toggle = screen.getByRole("button", { name: /Readable guide font/i });
    const initialCommand = screen.getByTestId("command-output").textContent;

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("main")).toHaveAttribute("data-guide-font", "proportional");
    expect(screen.getByTestId("command-output").textContent).toBe(initialCommand);
  });
});
