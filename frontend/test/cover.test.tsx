import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Cover } from "../app/components/Cover";

describe("<Cover>", () => {
  it("uses 'album by artist' as alt text", () => {
    render(<Cover url="https://i/x.png" album="The Wall" artist="Pink Floyd" />);
    expect(screen.getByAltText("The Wall by Pink Floyd")).toHaveAttribute("src", "https://i/x.png");
  });

  it("shows a placeholder for a null URL", () => {
    render(<Cover url={null} album="The Wall" artist="Pink Floyd" />);
    expect(screen.getByRole("img", { name: "The Wall by Pink Floyd" }).tagName).toBe("DIV");
  });

  it("falls back to the placeholder when the image fails to load", () => {
    render(<Cover url="https://i/broken.png" album="A" artist="B" />);
    fireEvent.error(screen.getByAltText("A by B"));
    expect(screen.getByRole("img", { name: "A by B" }).tagName).toBe("DIV");
  });
});
