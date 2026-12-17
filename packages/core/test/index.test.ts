import { describe, expect, it } from "vitest";
import { API_VERSION } from "../src/index";

describe("core", () => {
  it("states the plug-in interface version", () => {
    expect(API_VERSION).toBe(1);
  });
});
