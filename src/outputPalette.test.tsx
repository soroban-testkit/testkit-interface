import { render, screen, fireEvent } from "@testing-library/react";
import App from "./App";

describe("High-contrast output palette", () => {
  it("toggles high-contrast palette without changing the generated command", () => {
    render(<App />);
    const toggle = screen.getByRole("button", { name: /High-contrast palette/i });
    const initialCommand = screen.getByTestId("command-output").textContent;

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: /Generated command output/i })).toHaveClass(
      "output--high-contrast",
    );
    expect(screen.getByTestId("command-output").textContent).toBe(initialCommand);
  });
});
