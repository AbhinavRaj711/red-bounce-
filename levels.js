// Level definitions using clean 2D ASCII tilemaps + moving hazard configs
// Tile Legend:
// '.' = Air
// '#' = Terracotta Brick
// 'S' = Player Spawn
// 'O' = Golden Ring
// '^' = Floor Spike
// 'v' = Ceiling Spike
// 'C' = Checkpoint Crystal
// 'I' = Inflator (turns ball Big)
// 'D' = Deflator (shrinks Big ball to Normal)
// '~' = Water
// 'J' = Jump Pad (extra high bounce)
// '>' = Speed Pad (temporary speed boost)
// 'E' = Exit Gate

const TILE_SIZE = 40;

const LEVELS = [
  {
    id: 1,
    name: "Terracotta Hills",
    subtitle: "Roll, jump, collect every ring, and dodge the spikes",
    map: [
      "########################################################",
      "#......................................................#",
      "#......................................................#",
      "#......................................................#",
      "#.......................O....O.........................#",
      "#......................########........................#",
      "#.............O........................O...............#",
      "#............###......................###..............#",
      "#......O.........................................O.....#",
      "#.....###..........O........C........O..........###....#",
      "#..S..........O...###..^^..###..^^..###....O..........E#",
      "######..##..#####......##.......##.......#####..########",
      "######^^##^^#####^^^^^^^^^^^^^^^^^^^^^^^^#####^^########",
      "########################################################"
    ],
    movers: []
  },
  {
    id: 2,
    name: "Aqua Caverns",
    subtitle: "Inflate to float across water, deflate to fit narrow gaps",
    map: [
      "########################################################",
      "#......................................................#",
      "#......................................................#",
      "#......................................................#",
      "#....................O.....O...........................#",
      "#......................................................#",
      "#.......O.........I...............D......O.............#",
      "#......###.......###.............###....###............#",
      "#........................................#.............#",
      "#..S........O............C...............#....O.......E#",
      "#..........###...~~~...#####...~~~.......#...###..######",
      "######..######...~~~...........~~~..###..#...###..######",
      "######^^######~~~###~~~~~~~~~~~###~~###......###^^######",
      "########################################################"
    ],
    movers: [
      { col: 21, row: 7, axis: "x", range: 3.5, speed: 105 },
      { col: 47, row: 8, axis: "y", range: 2.2, speed: 95 }
    ]
  },
  {
    id: 3,
    name: "Skyline Gauntlet",
    subtitle: "Master jump pads, speed boosts, and size-switching puzzles",
    map: [
      "############################################################",
      "#..........................................................#",
      "#............O.......O..................O..................#",
      "#...........###.....###................###.................#",
      "#..................................................O.......#",
      "#......O...................C......................###......#",
      "#.....###.................###..............................#",
      "#.....................................I....................#",
      "#..S.......>....J...................#####......D..........E#",
      "#........####..###...~~~...O...~~~..#####.....###...########",
      "######...............~~~..###..~~~........#.........########",
      "######^^............^~~~^^^^^^^~~~^.......#..^^..^^.########",
      "############################################################"
    ],
    movers: [
      { col: 18, row: 4, axis: "x", range: 3.2, speed: 120 },
      { col: 34, row: 6, axis: "y", range: 2.2, speed: 110 },
      { col: 49, row: 6, axis: "x", range: 2.5, speed: 125 }
    ]
  }
];

function parseLevel(levelIndex) {
  const def = LEVELS[levelIndex];
  const rows = def.map.length;
  const cols = Math.max(...def.map.map((r) => r.length));

  const grid = [];
  const rings = [];
  const checkpoints = [];
  const inflators = [];
  const deflators = [];
  let spawn = { x: TILE_SIZE * 2.5, y: TILE_SIZE * 8 };
  let exitGate = { x: TILE_SIZE * (cols - 2.5), y: TILE_SIZE * (rows - 3) };

  for (let r = 0; r < rows; r++) {
    const rowStr = def.map[r].padEnd(cols, "#");
    const rowArr = [];
    for (let c = 0; c < cols; c++) {
      const ch = rowStr[c];
      const cx = (c + 0.5) * TILE_SIZE;
      const cy = (r + 0.5) * TILE_SIZE;

      if (ch === "S") {
        spawn = { x: cx, y: cy };
        rowArr.push(".");
      } else if (ch === "O") {
        rings.push({ id: `${r}-${c}`, x: cx, y: cy, collected: false });
        rowArr.push(".");
      } else if (ch === "C") {
        checkpoints.push({ id: `${r}-${c}`, x: cx, y: cy, active: false });
        rowArr.push(".");
      } else if (ch === "I") {
        inflators.push({ id: `${r}-${c}`, x: cx, y: cy });
        rowArr.push(".");
      } else if (ch === "D") {
        deflators.push({ id: `${r}-${c}`, x: cx, y: cy });
        rowArr.push(".");
      } else if (ch === "E") {
        exitGate = { x: cx, y: cy, open: false };
        rowArr.push(".");
      } else {
        rowArr.push(ch);
      }
    }
    grid.push(rowArr);
  }

  const movers = (def.movers || []).map((m, idx) => ({
    id: idx,
    baseX: (m.col + 0.5) * TILE_SIZE,
    baseY: (m.row + 0.5) * TILE_SIZE,
    x: (m.col + 0.5) * TILE_SIZE,
    y: (m.row + 0.5) * TILE_SIZE,
    axis: m.axis,
    rangePx: m.range * TILE_SIZE,
    speed: m.speed,
    phase: idx * 1.4,
    radius: 15
  }));

  return {
    id: def.id,
    name: def.name,
    subtitle: def.subtitle,
    rows,
    cols,
    width: cols * TILE_SIZE,
    height: rows * TILE_SIZE,
    grid,
    rings,
    checkpoints,
    inflators,
    deflators,
    movers,
    spawn,
    exitGate
  };
}
