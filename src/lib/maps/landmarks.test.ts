import { describe, expect, it } from "vitest";
import { inferLandmarkKind, LANDMARK_KINDS, LANDMARK_META, landmarkIconSvgString } from "./landmarks";

describe("landmark icon classifier", () => {
  it("classifies iconic Chinese and international places into fitting landmark types", () => {
    expect(inferLandmarkKind("故宫博物院", "风景名胜")).toBe("heritage");
    expect(inferLandmarkKind("东方明珠广播电视塔", "风景名胜")).toBe("tower");
    expect(inferLandmarkKind("广州塔")).toBe("tower");
    expect(inferLandmarkKind("景山公园", "公园广场")).toBe("nature");
    expect(inferLandmarkKind("西湖断桥")).toBe("nature");
    expect(inferLandmarkKind("四季民福烤鸭店", "餐饮服务")).toBe("food");
    expect(inferLandmarkKind("松赞林卡酒店", "住宿服务")).toBe("stay");
    expect(inferLandmarkKind("北京南站", "交通设施")).toBe("transit");
    expect(inferLandmarkKind("南锣鼓巷", "购物服务")).toBe("street");
    expect(inferLandmarkKind("神秘打卡点")).toBe("star");
  });

  it("respects explicit Chinese landmark labels stored in category", () => {
    for (const kind of LANDMARK_KINDS) {
      expect(inferLandmarkKind("任意名称", LANDMARK_META[kind].label)).toBe(kind);
    }
  });

  it("renders valid inline SVG strings for every landmark kind", () => {
    for (const kind of LANDMARK_KINDS) {
      const svg = landmarkIconSvgString(kind, 18);
      expect(svg).toContain('viewBox="0 0 24 24"');
      expect(svg).toContain("</svg>");
    }
  });
});
