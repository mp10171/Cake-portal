import { describe, expect, it } from "vitest";
import { childrenOf, depthOf, flatTree, pathLabel, subtreeIds } from "./tree";

const f = [
  { id: "b", name: "Birthday cake", parent_id: null },
  { id: "e", name: "Engagement", parent_id: null },
  { id: "boy", name: "Boy", parent_id: "b" },
  { id: "girl", name: "Girl", parent_id: "b" },
  { id: "car", name: "Cartoon", parent_id: "boy" },
];

describe("folder tree", () => {
  it("children, path, depth, label", () => {
    expect(childrenOf(f, null).map((x) => x.id)).toEqual(["b", "e"]);
    expect(childrenOf(f, "b").map((x) => x.id)).toEqual(["boy", "girl"]);
    expect(depthOf(f, "car")).toBe(3);
    expect(pathLabel(f, "car")).toBe("Birthday cake › Boy › Cartoon");
    expect(pathLabel(f, null)).toBe("");
  });
  it("subtree and flat order", () => {
    expect([...subtreeIds(f, "b")].sort()).toEqual(["b", "boy", "car", "girl"]);
    expect(flatTree(f).map((x) => `${x.depth}:${x.folder.id}`)).toEqual(["1:b", "2:boy", "3:car", "2:girl", "1:e"]);
  });
  it("survives a broken parent loop", () => {
    const loop = [{ id: "x", name: "X", parent_id: "y" }, { id: "y", name: "Y", parent_id: "x" }];
    expect(pathLabel(loop, "x")).toBe("Y › X");
  });
});
