/**
 * Cal State Fullerton campus layout.
 *
 * Local frame: metres on a tangent plane centred at 33.8823° N, 117.8851° W.
 * +X = east, +Z = south (a camera looking down -Z faces north), Y = up.
 *
 * Campus envelope: State College Blvd (west) → Associated Rd / SR-57 (east),
 * Nutwood Ave (south) → Yorba Linda Blvd (north): ≈ 0.85 km × 1.2 km, 241 acres.
 *
 * This hand-authored layout is a best-effort reconstruction (positions ±10–30 m).
 * `scripts/csuf-osm-to-json.mjs` produces the same `CampusData` shape from surveyed
 * OpenStreetMap footprints; drop its output into `data/campus.json` and the scene
 * uses it instead (see `loadCampus`).
 */

export type Pt = [number, number];

export type BuildingStyle =
  | 'brutalist'   // 1960s–70s cast concrete, deep horizontal window bands (McCarthy, Humanities, Pollak North)
  | 'finned'      // concrete with close vertical fins (Langsdorf, University Hall)
  | 'glass'       // 2000s curtain wall + stucco (Mihaylo, Dan Black, SRC, CS)
  | 'stucco'      // light stucco with punched windows (housing, TSU, EC, misc.)
  | 'brick'       // red brick (Visual Arts, Heritage House area)
  | 'garage'      // open-deck parking structure
  | 'arena'       // tall single volume with clerestory (Titan Gym, CPAC fly tower)
  | 'house'       // pitched-roof cottage (Heritage House, Alumni House)
  | 'bleachers';  // stepped stadium seating

export interface BuildingSpec {
  id: string;
  name?: string;
  code?: string;
  outer: Pt[];
  holes?: Pt[][];
  /** Above-ground storeys. */
  levels?: number;
  /** Total height (m); overrides levels × floor height. */
  height?: number;
  /** Raised base (m) for bridges / upper parts. */
  minHeight?: number;
  style?: BuildingStyle;
  /** Hex tint for the wall material. */
  tint?: string;
  /** Short blurb shown in the directory. */
  info?: string;
  /** Background/context building: lighter facade detail (no window surrounds, no roof plant). */
  simple?: boolean;
  /** Open-sided roof on posts (covered walks, carports, solar canopies): no walls, no collision. */
  canopy?: boolean;
  // Raw OSM tags carried by scripts/csuf-osm-to-json.mjs
  kind?: string;
  parking?: string;
  amenity?: string;
  leisure?: string;
  power?: string;
}

export type AreaKind =
  | 'grass' | 'plaza' | 'parking' | 'water' | 'garden' | 'wood' | 'orchard'
  | 'pitch:american_football' | 'pitch:baseball' | 'pitch:softball' | 'pitch:soccer' | 'pitch:tennis' | 'pitch:basketball' | 'pitch:generic'
  | 'track' | 'pool' | 'stadium' | 'mulch';

export interface AreaSpec { kind: AreaKind | string; name?: string; outer: Pt[]; holes?: Pt[][] }

export type LineKind =
  | 'hw:motorway' | 'hw:primary' | 'hw:secondary' | 'hw:tertiary' | 'hw:residential' | 'hw:service'
  | 'hw:footway' | 'hw:pedestrian' | 'hw:path' | 'hw:steps' | 'hw:cycleway';

export interface LineSpec { kind: LineKind | string; name?: string; width?: number; lanes?: number; pts: Pt[]; closed?: boolean; bridge?: boolean; oneway?: boolean; service?: string; footway?: string; tunnel?: boolean; layer?: number }

export interface CampusData {
  attribution: string;
  origin: { lat: number; lon: number };
  campus: Pt[][];
  buildings: BuildingSpec[];
  areas: AreaSpec[];
  lines: LineSpec[];
  trees: Pt[];
  pois: { kind: string; name: string; at: Pt }[];
}

// ─── shape helpers ──────────────────────────────────────────────────────────

/** Axis-aligned rectangle from its x/z extents. */
const box = (x0: number, z0: number, x1: number, z1: number): Pt[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Regular polygon / ellipse. */
function ellipse(cx: number, cz: number, rx: number, rz: number, n = 24, a0 = 0): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = a0 + (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz] as Pt;
  });
}

/** Stadium (running-track) outline: straights along Z. */
function stadiumShape(cx: number, cz: number, halfStraight: number, r: number, n = 14): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI; pts.push([cx + Math.cos(a) * r, cz - halfStraight + Math.sin(a) * r]); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; pts.push([cx + Math.cos(a) * r, cz + halfStraight + Math.sin(a) * r]); }
  return pts;
}

/** Circular sector (Becker Amphitheater seating, ball-field outfields). */
function sector(cx: number, cz: number, r: number, a0: number, a1: number, n = 16): Pt[] {
  const pts: Pt[] = [[cx, cz]];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return pts;
}

const deg = Math.PI / 180;

// ─── buildings ──────────────────────────────────────────────────────────────

const B: BuildingSpec[] = [
  // South campus (Nutwood Ave frontage)
  { id: 'sgmh', name: 'Steven G. Mihaylo Hall', code: 'SGMH', levels: 5, style: 'glass', tint: '#d9cdb7',
    outer: [[-182, 258], [-160, 258], [-160, 310], [-102, 310], [-102, 258], [-80, 258], [-80, 332], [-182, 332]],
    info: 'College of Business and Economics (2008). U-shaped, 5 storeys around a north-facing courtyard.' },
  { id: 'nps', name: 'Nutwood Parking Structure', code: 'NPS', levels: 5, height: 15.5, style: 'garage', tint: '#cfc9be',
    outer: box(-360, 262, -232, 342), info: 'Six-level public parking structure off Nutwood Ave.' },
  { id: 'src', name: 'Student Recreation Center', code: 'SRC', levels: 2, height: 13, style: 'glass', tint: '#d4c8b4',
    outer: [[66, 236], [168, 236], [168, 322], [100, 322], [100, 300], [66, 300]], info: 'Fitness centre, climbing wall and leisure pool (2008).' },
  { id: 'tsu', name: 'Titan Student Union', code: 'TSU', levels: 3, style: 'stucco', tint: '#e3d6bd',
    outer: [[-42, 108], [40, 108], [40, 126], [70, 126], [70, 192], [-42, 192]], info: 'Food court, Titan Bowl & Billiards, pavilions and the Titan Theatre.' },
  { id: 'tsh', name: 'Titan Shops (Bookstore)', code: 'TS', levels: 2, style: 'stucco', tint: '#dcccb0', outer: box(82, 118, 124, 170) },
  { id: 'shcc', name: 'Student Health & Counseling Center', code: 'SHCC', levels: 2, style: 'stucco', tint: '#e0d3bb', outer: box(134, 120, 184, 168) },
  { id: 'ec', name: 'Education-Classroom', code: 'EC', levels: 4, style: 'finned', tint: '#d6cfc2', outer: box(78, 28, 152, 92),
    info: 'College of Education classrooms.' },
  { id: 'cp', name: 'College Park', code: 'CP', levels: 6, style: 'glass', tint: '#c8c3ba', outer: box(-60, 404, 20, 440),
    info: 'Office building south of Nutwood Ave (Extension & International Programs).' },

  // Central core
  { id: 'pln', name: 'Pollak Library North', code: 'PLN', levels: 6, style: 'brutalist', tint: '#cbc3b3',
    outer: box(-58, -52, 48, 4), info: 'Original 1966 library tower: six storeys of cast concrete with deep window bands.' },
  { id: 'pls', name: 'Pollak Library South', code: 'PLS', levels: 4, style: 'glass', tint: '#d2c9b8',
    outer: box(-52, 4, 42, 62), info: '1996 expansion: the Pollak Library\'s main entrance, Starbucks and the Learning Commons.' },
  { id: 'h', name: 'Humanities-Social Sciences', code: 'H', levels: 6, style: 'brutalist', tint: '#cfc7b6',
    outer: [[-250, -98], [-212, -98], [-212, 28], [-250, 28]], info: 'College of Humanities & Social Sciences (1970).' },
  { id: 'lh', name: 'Langsdorf Hall', code: 'LH', levels: 7, style: 'finned', tint: '#d2cabb',
    outer: box(-282, 112, -208, 140), info: 'Administration tower: President\'s Office and Mihaylo\'s original home.' },
  { id: 'gh', name: 'Gordon Hall', code: 'GH', levels: 3, style: 'stucco', tint: '#ded3bf', outer: box(-336, 40, -292, 106) },
  { id: 'uh', name: 'University Hall', code: 'UH', levels: 4, style: 'finned', tint: '#d4ccbd', outer: box(-352, -72, -290, 8) },
  { id: 'mh', name: 'McCarthy Hall', code: 'MH', levels: 6, style: 'brutalist', tint: '#cdc4b2',
    outer: [[-206, -178], [-56, -178], [-56, -112], [-104, -112], [-104, -140], [-206, -140]],
    info: 'Natural Sciences & Mathematics — the campus\'s first permanent building (1963).' },
  { id: 'dbh', name: 'Dan Black Hall', code: 'DBH', levels: 4, style: 'glass', tint: '#d8ccb6',
    outer: [[-186, -262], [-76, -262], [-76, -214], [-120, -214], [-120, -226], [-186, -226]], info: 'Science labs and the Science Learning Center (2006).' },
  { id: 'e', name: 'Engineering', code: 'E', levels: 4, style: 'finned', tint: '#d0c8ba', outer: box(108, -102, 192, -40) },
  { id: 'cs', name: 'Computer Science', code: 'CS', levels: 4, style: 'glass', tint: '#d3cbbd', outer: box(110, -172, 172, -122) },
  { id: 'khs', name: 'Kinesiology & Health Science', code: 'KHS', levels: 3, style: 'stucco', tint: '#dccfb9', outer: box(226, -146, 304, -64) },
  { id: 'gym', name: 'Titan Gym', code: 'TG', height: 17, levels: 1, style: 'arena', tint: '#d7cdbb', outer: box(228, -52, 312, 22),
    info: 'Home of Titans basketball and volleyball (4,000 seats).' },
  { id: 'esps', name: 'Eastside Parking Structure', code: 'EPS', levels: 6, height: 18.5, style: 'garage', tint: '#cfc9be', outer: box(338, -118, 442, 30) },
  { id: 'esps2', name: 'Eastside South Parking Structure', code: 'EPSS', levels: 5, height: 15.5, style: 'garage', tint: '#cfc9be', outer: box(338, 58, 442, 150) },
  { id: 'gas', name: 'Gastronome / University Police', code: 'UP', levels: 2, style: 'stucco', tint: '#ddd1bb', outer: box(220, 70, 280, 112) },

  // West side (State College Blvd)
  { id: 'cpac', name: 'Clayes Performing Arts Center', code: 'CPAC', levels: 4, style: 'stucco', tint: '#e2d4ba',
    outer: [[-364, -196], [-276, -196], [-276, -104], [-364, -104]], info: 'Meng Concert Hall, Little Theatre and Young Theatre.' },
  { id: 'cpac-fly', name: 'Clayes Performing Arts Center', code: 'CPAC', height: 27, style: 'arena', tint: '#e2d4ba', outer: box(-340, -176, -304, -140) },
  { id: 'va-a', name: 'Visual Arts A', code: 'VA', levels: 2, style: 'brick', tint: '#a1614a', outer: box(-364, -286, -306, -232) },
  { id: 'va-b', name: 'Visual Arts B', code: 'VA', levels: 2, style: 'brick', tint: '#a1614a', outer: box(-294, -288, -248, -226) },
  { id: 'va-c', name: 'Visual Arts C', code: 'VA', levels: 2, style: 'brick', tint: '#a1614a', outer: box(-364, -330, -318, -296) },
  { id: 'va-d', name: 'Visual Arts D', code: 'VA', levels: 2, style: 'brick', tint: '#a1614a', outer: box(-304, -330, -248, -298) },
  { id: 'scps', name: 'State College Parking Structure', code: 'SCPS', levels: 5, height: 15.5, style: 'garage', tint: '#cfc9be', outer: box(-392, -440, -300, -334) },
  { id: 'rgc', name: 'Ruby Gerontology Center', code: 'RGC', levels: 2, style: 'stucco', tint: '#e0d4bd', outer: box(-282, -404, -238, -364) },
  { id: 'alh', name: 'Golleher Alumni House', code: 'ALH', levels: 1, height: 6.5, style: 'house', tint: '#e6dccb', outer: box(-220, -346, -186, -320) },
  { id: 'cc', name: 'Children\'s Center', code: 'CC', levels: 1, style: 'stucco', tint: '#e4d6bf', outer: box(-384, -540, -324, -486) },

  // Athletics (north-central)
  { id: 'th', name: 'Titan House', code: 'TH', levels: 2, style: 'stucco', tint: '#dfd2ba', outer: box(52, -398, 98, -372) },
  { id: 'ts-press', name: 'Titan Stadium Press Box', code: 'TSTD', levels: 1, height: 18, minHeight: 13, style: 'glass', tint: '#cfc8bb', outer: box(-122, -506, -114, -444) },
  { id: 'ts-west', name: 'Titan Stadium West Grandstand', code: 'TSTD', height: 13, style: 'garage', tint: '#c9c3b8', outer: box(-124, -540, -100, -410) },
  { id: 'gf-stand', name: 'Goodwin Field Grandstand', code: 'GF', height: 9, style: 'garage', tint: '#c9c3b8',
    outer: [[96, -372], [132, -360], [168, -372], [172, -362], [132, -346], [92, -362]] },

  // Corporation yard (east)
  { id: 'cy', name: 'Corporation Yard / Physical Plant', code: 'CY', levels: 1, height: 7, style: 'stucco', tint: '#d8d0c2', outer: box(236, -336, 330, -262) },
  { id: 'cy2', name: 'Central Plant', code: 'CPL', levels: 2, height: 10, style: 'stucco', tint: '#d6cec0', outer: box(250, -244, 300, -214) },

  // Student housing (north)
  { id: 'hs-ash', name: 'Ash Hall (Student Housing)', levels: 4, style: 'stucco', tint: '#e6d8bf', outer: [[-262, -706], [-196, -706], [-196, -690], [-246, -690], [-246, -650], [-262, -650]] },
  { id: 'hs-birch', name: 'Birch Hall (Student Housing)', levels: 4, style: 'stucco', tint: '#e2cfb2', outer: [[-176, -706], [-110, -706], [-110, -650], [-126, -650], [-126, -690], [-176, -690]] },
  { id: 'hs-cedar', name: 'Cedar Hall (Student Housing)', levels: 5, style: 'stucco', tint: '#e8dcc6', outer: box(-262, -628, -196, -610) },
  { id: 'hs-elm', name: 'Elm Hall (Student Housing)', levels: 5, style: 'stucco', tint: '#dfcfb6', outer: box(-176, -628, -110, -610) },
  { id: 'hs-fir', name: 'Fir Hall (Student Housing)', levels: 4, style: 'stucco', tint: '#e6d8bf', outer: box(-90, -706, -40, -650) },
  { id: 'hs-gin', name: 'Juniper Hall (Student Housing)', levels: 4, style: 'stucco', tint: '#e2cfb2', outer: box(-90, -628, -40, -592) },
  { id: 'gastronome', name: 'The Gastronome (Dining Hall)', levels: 2, height: 9, style: 'glass', tint: '#ddd0b8', outer: box(-176, -580, -110, -548),
    info: 'All-you-care-to-eat residential dining hall.' },
  { id: 'hs-commons', name: 'Housing Commons & Community Center', levels: 2, style: 'stucco', tint: '#e4d4b9', outer: box(-262, -580, -206, -548) },

  // Fullerton Arboretum (north-east)
  { id: 'heritage', name: 'Heritage House (1894)', levels: 2, height: 9.5, style: 'house', tint: '#efe6d2', outer: box(318, -706, 336, -690),
    info: 'Restored Eastlake-style Victorian doctor\'s home and office, moved to the Arboretum in 1972.' },
  { id: 'arb-vc', name: 'Arboretum Visitor Center', levels: 1, height: 5.5, style: 'house', tint: '#d9c9a8', outer: box(240, -616, 276, -596) },
  { id: 'arb-pav', name: 'Arboretum Pavilion', levels: 1, height: 5, style: 'house', tint: '#cbb38e', outer: box(204, -656, 226, -640) },

  // Hope International University (neighbour, south-east)
  { id: 'hiu-1', name: 'Hope International University', levels: 3, style: 'stucco', tint: '#e8dcc2', outer: box(318, 210, 400, 250) },
  { id: 'hiu-2', name: 'Hope International University', levels: 2, style: 'stucco', tint: '#e8dcc2', outer: box(318, 280, 380, 330) },
  { id: 'hiu-3', name: 'Hope International University', levels: 3, style: 'stucco', tint: '#e8dcc2', outer: box(412, 260, 470, 340) },
];

// ─── areas ──────────────────────────────────────────────────────────────────

const A: AreaSpec[] = [
  // Lawns and plazas
  { kind: 'grass', name: 'The Quad', outer: box(-196, -92, -72, 34) },
  { kind: 'plaza', name: 'Becker Amphitheater', outer: sector(0, 64, 34, 20 * deg, 160 * deg) },
  { kind: 'plaza', name: 'Titan Walk Plaza', outer: box(-72, 64, 76, 104) },
  { kind: 'plaza', name: 'Pollak Library Plaza', outer: box(-72, -92, 74, -56) },
  { kind: 'plaza', name: 'Mihaylo Hall Courtyard', outer: box(-158, 240, -104, 308) },
  { kind: 'plaza', name: 'TSU Plaza', outer: box(-42, 194, 70, 232) },
  { kind: 'grass', name: 'Central Lawn', outer: box(-40, -110, 96, -96) },
  { kind: 'grass', outer: box(-286, 150, -200, 236) },
  { kind: 'grass', outer: box(-196, 46, -92, 100) },
  { kind: 'grass', outer: box(-272, -212, -210, -110) },
  { kind: 'grass', outer: box(200, 160, 300, 230) },
  { kind: 'grass', outer: box(-30, -330, 40, -200) },
  { kind: 'grass', outer: box(60, -330, 210, -200) },
  { kind: 'grass', outer: box(-250, -760, -40, -718) },
  { kind: 'grass', name: 'Housing Quad', outer: box(-196, -690, -126, -640) },
  { kind: 'pool', name: 'SRC Leisure Pool', outer: box(176, 248, 214, 300) },

  // Athletics
  { kind: 'track', name: 'Titan Stadium Track', outer: stadiumShape(-40, -475, 42, 38) },
  { kind: 'pitch:american_football', name: 'Titan Stadium', outer: box(-72, -530, -8, -420) },
  { kind: 'pitch:baseball', name: 'Goodwin Field', outer: sector(132, -366, 118, -135 * deg, -45 * deg, 20) },
  { kind: 'pitch:softball', name: 'Anderson Family Field', outer: sector(270, -390, 72, -135 * deg, -45 * deg, 16) },
  { kind: 'pitch:soccer', name: 'Titan Intramural Field', outer: box(-10, -640, 110, -560) },
  { kind: 'pitch:tennis', name: 'Titan Tennis Courts', outer: box(140, -610, 210, -548) },
  { kind: 'pitch:basketball', outer: box(220, -170, 300, -150) },

  // Arboretum (26 acres)
  { kind: 'garden', name: 'Fullerton Arboretum', outer: [[150, -860], [440, -860], [440, -560], [290, -560], [290, -620], [150, -620]] },
  { kind: 'water', name: 'Arboretum Pond', outer: ellipse(270, -760, 42, 22, 28, 0.3) },
  { kind: 'water', outer: ellipse(360, -660, 16, 10, 20) },
  { kind: 'wood', outer: ellipse(390, -800, 40, 50, 18) },
  { kind: 'wood', outer: ellipse(200, -700, 36, 46, 18) },
  { kind: 'orchard', name: 'Citrus Grove', outer: box(320, -640, 430, -570) },

  // Surface parking
  { kind: 'parking', name: 'Lot A', outer: box(-392, -840, -40, -770) },
  { kind: 'parking', name: 'Lot G', outer: box(-392, -740, -290, -560) },
  { kind: 'parking', name: 'Lot E', outer: box(338, -540, 460, -170) },
  { kind: 'parking', name: 'Lot I', outer: box(338, 170, 460, 195) },
  { kind: 'parking', name: 'Lot D', outer: box(-392, -310, -380, -200) },
  { kind: 'parking', name: 'Lot F', outer: box(190, -60, 220, 20) },
  { kind: 'parking', name: 'Lot J', outer: box(-110, -840, 120, -770) },
  { kind: 'parking', name: 'Lot S', outer: box(-230, 236, -196, 342) },
  { kind: 'parking', name: 'Lot C', outer: box(-392, 120, -350, 240) },
  { kind: 'parking', name: 'Titan House Lot', outer: box(110, -420, 210, -410) },
];

// ─── roads & walkways ───────────────────────────────────────────────────────

const L: LineSpec[] = [
  // City arterials around the campus
  { kind: 'hw:primary', name: 'State College Boulevard', lanes: 6, width: 30, pts: [[-414, 460], [-414, -940]] },
  { kind: 'hw:primary', name: 'Nutwood Avenue', lanes: 6, width: 28, pts: [[-700, 378], [560, 378]] },
  { kind: 'hw:primary', name: 'Yorba Linda Boulevard', lanes: 4, width: 24, pts: [[-700, -884], [-200, -884], [100, -892], [560, -910]] },
  { kind: 'hw:motorway', name: 'Orange Freeway (SR-57)', lanes: 8, width: 44, pts: [[570, 520], [560, 0], [548, -500], [536, -1000]] },
  { kind: 'hw:secondary', name: 'Associated Road', lanes: 4, width: 20, pts: [[480, 366], [480, -876]] },
  { kind: 'hw:secondary', name: 'Commonwealth Avenue', lanes: 4, width: 18, pts: [[-700, 0], [-430, 0]] },
  { kind: 'hw:tertiary', name: 'Dorothy Lane', lanes: 2, width: 12, pts: [[-700, -480], [-430, -480]] },

  // Campus drives (service loop)
  { kind: 'hw:service', name: 'Gymnasium Campus Drive', width: 9, pts: [[-400, -460], [-260, -460], [-150, -440], [40, -440], [210, -440], [322, -440], [470, -440]] },
  { kind: 'hw:service', name: 'Titan Drive', width: 9, pts: [[-400, -540], [-300, -540], [-300, -760], [-270, -764], [130, -764], [140, -740], [140, -620]] },
  { kind: 'hw:service', name: 'Arboretum Drive', width: 8, pts: [[470, -560], [300, -560], [292, -600]] },
  { kind: 'hw:service', name: 'Campus Drive East', width: 9, pts: [[322, -440], [322, -170], [322, 160], [470, 160]] },
  { kind: 'hw:service', name: 'Campus Drive South', width: 9, pts: [[-400, 360], [-200, 360], [40, 360], [210, 360], [322, 360], [470, 360]] },
  { kind: 'hw:service', name: 'Commonwealth Entry', width: 9, pts: [[-400, 0], [-366, 0], [-366, 40]] },
  { kind: 'hw:service', pts: [[322, 40], [470, 40]], width: 8 },
  { kind: 'hw:service', pts: [[-366, 240], [-366, 360]], width: 8 },
  { kind: 'hw:service', pts: [[-345, -440], [-345, -334]], width: 8 },

  // Pedestrian spine ("Titan Walk") Nutwood → TSU → library → McCarthy → stadium
  { kind: 'hw:pedestrian', name: 'Titan Walk', width: 10, pts: [[-6, 366], [-6, 232], [-6, 194]] },
  { kind: 'hw:pedestrian', width: 9, pts: [[-6, -56], [-6, -96], [-30, -190], [-30, -330], [-30, -430]] },
  // East–west promenades
  { kind: 'hw:pedestrian', name: 'Quad Walk', width: 8, pts: [[-290, -40], [-250, -40], [-196, -40], [-58, -40]] },
  { kind: 'hw:pedestrian', width: 8, pts: [[-400, 70], [-336, 70], [-200, 72], [-72, 80], [76, 80], [220, 84], [322, 84]] },
  { kind: 'hw:pedestrian', width: 7, pts: [[-210, -196], [-56, -196], [100, -196], [214, -196], [322, -196]] },
  { kind: 'hw:pedestrian', width: 6, pts: [[48, -30], [100, -30], [200, -30], [220, -30]] },
  { kind: 'hw:pedestrian', width: 6, pts: [[-276, -150], [-206, -150]] },
  { kind: 'hw:pedestrian', width: 6, pts: [[-56, -120], [60, -120], [108, -120]] },
  { kind: 'hw:pedestrian', width: 7, pts: [[-6, 232], [70, 232], [200, 232], [322, 232]] },
  { kind: 'hw:pedestrian', width: 7, pts: [[-232, 220], [-196, 220], [-120, 220], [-42, 210]] },
  // North–south secondary walks
  { kind: 'hw:footway', width: 5, pts: [[-280, 360], [-280, 236], [-286, 150], [-290, 40]] },
  { kind: 'hw:footway', width: 5, pts: [[-270, -100], [-270, -212], [-270, -340], [-230, -420], [-230, -540]] },
  { kind: 'hw:footway', width: 5, pts: [[200, 230], [200, 120], [200, -30], [204, -200], [214, -330], [214, -440]] },
  { kind: 'hw:footway', width: 5, pts: [[96, 28], [96, -40], [96, -200]] },
  { kind: 'hw:footway', width: 5, pts: [[-96, -196], [-96, -262], [-96, -340], [-60, -430]] },
  { kind: 'hw:footway', width: 5, pts: [[-196, -540], [-196, -640], [-186, -760]] },
  { kind: 'hw:footway', width: 4, pts: [[-110, -560], [-30, -560], [-30, -640]] },
  // Arboretum trails (loop)
  { kind: 'hw:path', width: 3, pts: [[160, -620], [200, -640], [240, -700], [230, -790], [280, -830], [360, -820], [420, -760], [400, -690], [340, -680], [300, -640], [292, -600]] },
  { kind: 'hw:path', width: 2.5, pts: [[240, -700], [300, -720], [340, -760], [360, -820]] },
  { kind: 'hw:path', width: 2.5, pts: [[300, -720], [326, -700]] },
];

// ─── trees (signature avenues; the scene scatters more in lawns) ─────────────

const T: Pt[] = [];
const row = (x0: number, z0: number, x1: number, z1: number, step: number) => {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
  for (let i = 0; i <= n; i++) T.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
};
row(-198, -88, -198, 30, 12);  // Quad edges
row(-70, -88, -70, 30, 12);
row(-12, 360, -12, 240, 10);   // Titan Walk avenue
row(0, 360, 0, 240, 10);
row(-392, 440, -392, -900, 18); // State College parkway
row(-680, 362, 540, 362, 18);   // Nutwood parkway
row(-290, -48, -58, -48, 14);   // Quad Walk
row(-210, -204, 322, -204, 14);

export const HAND_LAYOUT: CampusData = {
  attribution: 'Hand-authored approximation of the CSUF campus layout.',
  origin: { lat: 33.8823, lon: -117.8851 },
  campus: [box(-400, -870, 470, 366)],
  buildings: B,
  areas: A,
  lines: L,
  trees: T,
  pois: [],
};

/**
 * Prefer surveyed OSM data when `data/campus.json` exists (generated by
 * scripts/csuf-osm-to-json.mjs); otherwise use the hand layout.
 */
export async function loadCampus(): Promise<CampusData> {
  const mods = import.meta.glob<{ default: CampusData }>('./data/campus.json');
  const loader = mods['./data/campus.json'];
  if (loader) {
    const osm = (await loader()).default;
    if (osm.buildings?.length) return adaptOsm(osm);
  }
  return HAND_LAYOUT;
}

/** Name → style/levels hints, applied to OSM buildings that lack tags. */
export const STYLE_HINTS: { match: RegExp; style: BuildingStyle; levels?: number; height?: number; tint?: string }[] = [
  { match: /mihaylo/i, style: 'glass', levels: 5, tint: '#d9cdb7' },
  { match: /poll?ac?k.*north|library north/i, style: 'brutalist', levels: 6 },
  { match: /poll?ac?k|library/i, style: 'brutalist', levels: 5 },
  { match: /mccarthy/i, style: 'brutalist', levels: 6 },
  { match: /humanities/i, style: 'brutalist', levels: 6 },
  { match: /langsdorf/i, style: 'finned', levels: 7 },
  { match: /university hall/i, style: 'finned', levels: 4 },
  { match: /dan black/i, style: 'glass', levels: 4 },
  { match: /education/i, style: 'finned', levels: 4 },
  { match: /engineering/i, style: 'finned', levels: 4 },
  { match: /computer science/i, style: 'glass', levels: 4 },
  { match: /student union|tsu/i, style: 'stucco', levels: 3 },
  { match: /recreation/i, style: 'glass', height: 13 },
  { match: /titan gym|gymnasium/i, style: 'arena', height: 17 },
  { match: /parking|structure/i, style: 'garage' },
  { match: /visual arts/i, style: 'brick', levels: 2 },
  { match: /performing arts|clayes/i, style: 'stucco', levels: 4 },
  { match: /heritage house|alumni/i, style: 'house' },
  { match: /gord[ao]n hall/i, style: 'stucco', levels: 4 },
  { match: /\b(acacia|birch|cypress|elm|fig|holly|juniper|manzanita|oak|pine|willow|laurel|sycamore|valencia)\b.*hall|housing|residence|dorm/i, style: 'stucco', levels: 4 },
  { match: /hall/i, style: 'stucco', levels: 4 },
];

const PALETTE = ['#e4d8c2', '#dccdb4', '#e8e0d0', '#d6c8b0', '#e0d2bc', '#cfc6b8', '#e9dcc6'];

/**
 * Turn raw OSM building records into specs the generator understands:
 * styles from tags and names, sensible storey defaults, canopies for roofs
 * and carports, and drop duplicate outlines nested inside a larger one.
 */
function adaptOsm(d: CampusData): CampusData {
  const area = (p: Pt[]) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a / 2); };
  const inside = (x: number, z: number, p: Pt[]) => {
    let r = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, zi] = p[i], [xj, zj] = p[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) r = !r;
    }
    return r;
  };
  const onCampus = (x: number, z: number) => d.campus.some((c) => inside(x, z, c));
  const garages: BuildingSpec[] = [];
  const out: BuildingSpec[] = [];
  for (const b of d.buildings) {
    const k = b.kind ?? 'yes';
    const s: BuildingSpec = { ...b };
    const [cx, cz] = b.outer.reduce((a, p) => [a[0] + p[0] / b.outer.length, a[1] + p[1] / b.outer.length], [0, 0]);
    const hint = b.name ? STYLE_HINTS.find((h) => h.match.test(b.name!)) : undefined;
    if (k === 'roof' || k === 'carport' || k === 'canopy' || b.power) {
      s.canopy = true; s.style = 'stucco'; s.minHeight = b.minHeight ?? 3.2; s.height = (b.minHeight ?? 3.2) + 0.45;
    } else if (b.parking === 'multi-storey' || k === 'parking' || /parking structure/i.test(b.name ?? '')) {
      s.style = 'garage'; s.levels = b.levels ?? 5; s.height = b.height ?? s.levels * 3.1 + 1.1;
      garages.push(s);
    } else if (b.leisure === 'bleachers' || k === 'grandstand') {
      s.style = 'bleachers'; s.height = b.height ?? 8;
    } else if (k === 'stadium') {
      s.style = 'arena'; s.height = b.height ?? 12;
    } else if (k === 'house' || k === 'detached') {
      s.style = 'house'; s.levels = b.levels ?? 1;
    } else if (k === 'greenhouse') {
      s.style = 'glass'; s.levels = 1; s.height = 5;
    } else {
      s.style = hint?.style ?? 'stucco';
      s.levels = b.levels ?? hint?.levels ?? (k === 'apartments' ? 2 : k === 'university' || k === 'public' || k === 'school' ? 3 : 1);
      if (!b.height && hint?.height) s.height = hint.height;
    }
    s.tint = hint?.tint ?? PALETTE[Math.abs(hashStr(b.id)) % PALETTE.length];
    if (!onCampus(cx, cz) && !b.name) s.simple = true;
    if (!b.name) s.name = onCampus(cx, cz) ? 'Campus building' : 'Off-campus';
    out.push(s);
  }
  // Solar canopies on garage roofs sit above the top deck.
  for (const s of out) {
    if (!s.canopy) continue;
    const [cx, cz] = s.outer[0];
    const g = garages.find((g) => inside(cx, cz, g.outer) || s.outer.some(([x, z]) => inside(x, z, g.outer)));
    if (g) { s.minHeight = (g.height ?? 15) + 2.8; s.height = s.minHeight + 0.4; }
  }
  // Drop outlines wholly inside a larger, at-least-as-tall building (duplicate mapping).
  const solid = out.filter((s) => !s.canopy);
  const keep = out.filter((s) => {
    if (s.canopy) return true;
    const a = area(s.outer);
    return !solid.some((o) => o !== s && area(o.outer) > a && (o.levels ?? 1) >= (s.levels ?? 1) && s.outer.every(([x, z]) => inside(x, z, o.outer)));
  });
  return { ...d, buildings: keep };
}

function hashStr(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
