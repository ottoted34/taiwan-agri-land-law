import { expect, it, vi } from "vitest";
import { getLaw, getVersion } from "./data";

it("轉換舊 RMIS 連結及沿革，保留尚未轉換的法規", async () => {
  vi.stubGlobal("window", {agriOffline: {
    "manifest.json": {law_redirects: {"RMIS-2007": "M0030068"}},
    "laws/M0030068.json": {id:"M0030068"},
    "laws/RMIS-2004.json": {id:"RMIS-2004"},
    "versions/M0030068/rmis-h1.json": {version_id:"rmis-h1"},
  }});
  try {
    expect((await getLaw("RMIS-2007")).id).toBe("M0030068");
    expect((await getLaw("RMIS-2004")).id).toBe("RMIS-2004");
    expect(await getVersion("RMIS-2007","rmis-h1")).toEqual({version_id:"rmis-h1"});
  } finally { vi.unstubAllGlobals(); }
});
