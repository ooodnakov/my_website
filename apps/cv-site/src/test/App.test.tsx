import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "@/App";
import { cvContent } from "@/content";

describe("CV App", () => {
  it("renders English CV on root route and toggles theme", () => {
    window.history.pushState({}, "", "/");
    render(<App />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(cvContent.en.hero.name);
    expect(screen.getByText(cvContent.en.sections.experience)).toBeInTheDocument();

    const toggle = screen.getByRole("button", { name: cvContent.en.toggleThemeLabel });
    const wasDark = document.documentElement.classList.contains("dark");
    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains("dark")).toBe(!wasDark);
  });

  it("renders Russian CV on /ru route", () => {
    window.history.pushState({}, "", "/ru");
    render(<App />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(cvContent.ru.hero.name);
    expect(screen.getByText(cvContent.ru.sections.experience)).toBeInTheDocument();
  });

  it("renders 404 page on unknown routes", () => {
    window.history.pushState({}, "", "/non-existent-route");
    render(<App />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("404");
  });
});
