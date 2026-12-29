import { expect, test } from "bun:test";

import { render, screen } from "@testing-library/react";

import { JarvisChat } from "./jarvis-chat";

test("Jarvis chat shows its greeting and message input", () => {
  render(<JarvisChat appName="Jarvis" />);

  expect(screen.getByRole("heading", { name: "Bonjour, je suis Jarvis." })).toBeTruthy();
  expect(screen.getByPlaceholderText("Ou écris ici...")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Envoyer" })).toBeTruthy();
});
