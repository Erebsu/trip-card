/**
 * Curated travel landmark icons and map themes for Trip Card.
 * Icons are minimal hand-crafted SVGs so they render crisply inside both React
 * components and AMap custom DOM markers with zero external asset requests.
 */

export const LANDMARK_KINDS = [
  "heritage",
  "tower",
  "nature",
  "food",
  "stay",
  "transit",
  "street",
  "star",
] as const;

export type LandmarkKind = (typeof LANDMARK_KINDS)[number];

export type LandmarkMeta = {
  kind: LandmarkKind;
  label: string;
  color: string;
  tint: string;
  /** Inner SVG paths for a 24x24 viewBox (stroke="currentColor"). */
  svgPaths: string;
};

export const LANDMARK_META: Record<LandmarkKind, LandmarkMeta> = {
  heritage: {
    kind: "heritage",
    label: "古建名胜",
    color: "#b83a2b",
    tint: "#f9ebe8",
    // Swept-eave palace / temple pavilion silhouette
    svgPaths:
      '<path d="M3 9.5C6.5 9 9.5 6.8 12 4c2.5 2.8 5.5 5 9 5.5"/><path d="M5 10v2.5h14V10"/><path d="M7 12.5V19M12 12.5V19M17 12.5V19"/><path d="M4 19h16"/>',
  },
  tower: {
    kind: "tower",
    label: "地标高塔",
    color: "#7c3f8a",
    tint: "#f3ebf6",
    // Iconic landmark tower / observation needle
    svgPaths:
      '<path d="M12 2.5V6"/><circle cx="12" cy="8.5" r="2.2"/><path d="M10.4 10.6 8.5 20.5M13.6 10.6l1.9 9.9"/><path d="M9.3 15.5h5.4M7 20.5h10"/>',
  },
  nature: {
    kind: "nature",
    label: "山川湖海",
    color: "#2c6e50",
    tint: "#e8f3ee",
    // Mountain peaks + water wave
    svgPaths:
      '<path d="m3.5 16.5 5.2-8.2 3.6 5.2 2.4-3.4 5.8 6.4"/><path d="M3.5 19.5c2 1 3.8 1 5.8 0 1.8-.9 3.6-.9 5.4 0 2 1 3.8 1 5.8 0"/>',
  },
  food: {
    kind: "food",
    label: "美食咖啡",
    color: "#c26a1b",
    tint: "#fbf1e4",
    // Steaming bowl / cafe cup
    svgPaths:
      '<path d="M8.5 5.5c0 1 .9 1.3.9 2.3M12 4.5c0 1 .9 1.3.9 2.3M15.5 5.5c0 1 .9 1.3.9 2.3"/><path d="M4.5 11.5h15a7.5 7.5 0 0 1-15 0Z"/><path d="M8.5 19.5h7"/>',
  },
  stay: {
    kind: "stay",
    label: "民宿酒店",
    color: "#2d5f7c",
    tint: "#e8f1f6",
    // Cozy pitched-roof guesthouse
    svgPaths:
      '<path d="M3.5 11.5 12 4.5l8.5 7"/><path d="M6 10.5V19.5h12v-9"/><path d="M10 19.5v-5h4v5"/>',
  },
  transit: {
    kind: "transit",
    label: "交通枢纽",
    color: "#43556b",
    tint: "#ecf0f4",
    // High-speed train / station badge
    svgPaths:
      '<rect x="6" y="4" width="12" height="12.5" rx="3"/><path d="M6 11h12"/><circle cx="9.2" cy="13.8" r="0.8" fill="currentColor"/><circle cx="14.8" cy="13.8" r="0.8" fill="currentColor"/><path d="m8.5 16.5-2 3.5M15.5 16.5l2 3.5"/>',
  },
  street: {
    kind: "street",
    label: "老街市集",
    color: "#b44b4b",
    tint: "#faecec",
    // Traditional street lantern
    svgPaths:
      '<path d="M12 3v2.2"/><ellipse cx="12" cy="11.5" rx="5.5" ry="6"/><path d="M9.5 5.8c-1.5 2.4-1.5 8.8 0 11.4M14.5 5.8c1.5 2.4 1.5 8.8 0 11.4"/><path d="M9.5 17.5h5M12 17.5V21"/>',
  },
  star: {
    kind: "star",
    label: "打卡星标",
    color: "#b83a2b",
    tint: "#f9ebe8",
    // Postcard travel compass star
    svgPaths:
      '<path d="m12 3.5 2.4 5.4 5.9.6-4.4 3.9 1.3 5.8L12 16.2 6.8 19.2l1.3-5.8-4.4-3.9 5.9-.6L12 3.5Z"/>',
  },
};

const KEYWORDS: Array<[LandmarkKind, RegExp]> = [
  [
    "stay",
    /民宿酒店|住宿|酒店|宾馆|民宿|客栈|青旅|度假村|旅馆|公寓|hotel|hostel|resort/i,
  ],
  [
    "food",
    /美食咖啡|餐饮|餐厅|饭店|咖啡|茶馆|茶室|奶茶|火锅|烧烤|小吃|面馆|夜市|酒馆|酒吧|烘焙|甜品|食堂|菜馆|烤鸭|cafe|coffee|restaurant/i,
  ],
  [
    "transit",
    /交通枢纽|交通设施|火车站|高铁|地铁|机场|航站楼|码头|港口|客运站|口岸|(?:南|北|东|西|虹桥|中心)?站$|station|airport|terminal/i,
  ],
  [
    "tower",
    /地标高塔|东方明珠|广州塔|电视塔|铁塔|摩天|中心大厦|观景台|钟楼|鼓楼|宝塔|雷峰塔|大雁塔|小蛮腰|skytree|tower/i,
  ],
  [
    "heritage",
    /古建名胜|故宫|博物|美术馆|纪念馆|寺院|寺|庙|宫|陵|长城|遗址|书院|牌坊|园林|教堂|城堡|shrine|temple|museum|palace/i,
  ],
  [
    "nature",
    /山川湖海|自然风光|公园|山|湖|海滩|沙滩|岛|瀑布|峡谷|森林|湿地|草原|风景区|植物园|动物园|雪山|温泉|park|mountain|lake|beach/i,
  ],
  [
    "street",
    /老街市集|购物|胡同|老街|古镇|古街|步行街|广场|书店|文创|艺术区|市集|商业街|商场|巷|弄|street|market|plaza/i,
  ],
];

/** Infers the best matching landmark icon from place name and category text. */
export function inferLandmarkKind(name: string, category?: string | null): LandmarkKind {
  // Explicit user-selected landmark label always takes priority.
  const trimmedCategory = category?.trim();
  if (trimmedCategory) {
    for (const kind of LANDMARK_KINDS) {
      if (LANDMARK_META[kind].label === trimmedCategory) return kind;
    }
  }
  const combined = `${category ?? ""} ${name}`;
  for (const [kind, pattern] of KEYWORDS) {
    if (pattern.test(combined)) return kind;
  }
  return "star";
}

export function landmarkIconSvgString(kind: LandmarkKind, size = 16): string {
  const meta = LANDMARK_META[kind];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${meta.svgPaths}</svg>`;
}

export const AMAP_THEMES = [
  { id: "whitesmoke", label: "素雅手账", styleUrl: "amap://styles/whitesmoke" },
  { id: "fresh", label: "清新旅途", styleUrl: "amap://styles/fresh" },
  { id: "macaron", label: "马卡龙", styleUrl: "amap://styles/macaron" },
  { id: "dark", label: "夜游暗色", styleUrl: "amap://styles/dark" },
] as const;

export type AmapThemeId = (typeof AMAP_THEMES)[number]["id"];
