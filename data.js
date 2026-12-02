window.ENV_STUDIO_DATA = {
  dimensions: [
    {
      id: "observability",
      name: "Observability",
      options: ["Fully Observable", "Partially Observable", "Unobservable"],
      defaultLabel: "Partially Observable",
      defaultAssumption:
        "No explicit sensor scope was provided; assumed Partially Observable because real-world agents typically face noise, occlusion, or hidden state.",
      rubric: [
        {
          label: "Fully Observable",
          rule: "Sensors give access to the complete state of the environment relevant to the choice of action at every point in time.",
          keywords: ["fully observable", "full visibility", "complete state", "entire board", "entire grid", "perfect information", "no hidden", "all squares visible", "visible at all times", "all positions visible", "sees everything"]
        },
        {
          label: "Partially Observable",
          rule: "Sensors are noisy, limited in range, occluded, or miss hidden variables (e.g., other agents' internal plans or off-camera obstacles).",
          keywords: ["partially observable", "partial", "noisy", "noisy sensor", "occlusion", "occluded", "blocked", "blind spot", "fog", "hidden card", "hidden state", "local view", "dropouts", "limited sensor", "uncertain perception", "artifacts"]
        },
        {
          label: "Unobservable",
          rule: "The agent has no sensors at all and must act purely on prior knowledge or open-loop plans.",
          keywords: ["unobservable", "no sensors", "blind", "zero feedback", "sensorless", "open-loop"]
        }
      ]
    },
    {
      id: "determinism",
      name: "Determinism",
      options: ["Deterministic", "Stochastic", "Strategic"],
      defaultLabel: "Stochastic",
      defaultAssumption:
        "Transition predictability was underspecified; assumed Stochastic to account for unmodeled noise or external disturbances.",
      rubric: [
        {
          label: "Deterministic",
          rule: "The next state is completely determined by the current state and the single agent's executed action.",
          keywords: ["deterministic", "exact outcome", "predictable", "no randomness", "fixed rules", "guaranteed transition"]
        },
        {
          label: "Stochastic",
          rule: "Transitions involve randomness, physical uncertainty, sensor/actuator noise, or unpredictable exogenous events.",
          keywords: ["stochastic", "non-deterministic", "nondeterministic", "unpredictable", "random", "probabilistic", "uncertain", "weather", "wind", "wind gusts", "crowded", "traffic", "noise", "slippery", "breakdown", "chance", "dice", "risk"]
        },
        {
          label: "Strategic",
          rule: "The environment is deterministic except for the actions of other rational/adversarial agents (e.g., board games).",
          keywords: ["strategic", "opponent", "adversarial", "two-player", "turn-taking rival", "game against", "competing agent"]
        }
      ]
    },
    {
      id: "episodic",
      name: "Episodic vs. Sequential",
      options: ["Episodic", "Sequential"],
      defaultLabel: "Sequential",
      defaultAssumption:
        "Temporal dependency was not stated; assumed Sequential since most decision tasks carry state across actions.",
      rubric: [
        {
          label: "Episodic",
          rule: "Experience divides into atomic episodes; the current decision does not affect future episodes.",
          keywords: ["episodic", "independent episode", "one-shot", "single image", "stateless", "defective part", "per-item classification", "no future impact"]
        },
        {
          label: "Sequential",
          rule: "The current decision affects future states, available options, or long-term rewards.",
          keywords: ["sequential", "multi-step", "long-term", "future state", "affects future", "future safety", "planning", "navigation", "navigates", "trajectory", "intersecting", "cumulative", "turn-by-turn", "in turns", "subsequent"]
        }
      ]
    },
    {
      id: "dynamics",
      name: "Static vs. Dynamic",
      options: ["Static", "Dynamic", "Semidynamic"],
      defaultLabel: "Dynamic",
      defaultAssumption:
        "World progression during deliberation was omitted; assumed Dynamic as real-time constraints cannot be safely ruled out.",
      rubric: [
        {
          label: "Static",
          rule: "The environment does not change while the agent is deliberating, and performance does not decay with thinking time.",
          keywords: ["static", "world pauses", "does not change", "only changes when", "untimed", "no time pressure", "stationary"]
        },
        {
          label: "Dynamic",
          rule: "The environment continues changing independently while the agent computes its next action.",
          keywords: ["dynamic", "real-time", "real time", "evolving", "moving traffic", "move on their own", "changing wind", "pedestrians", "live market", "continuous change", "world evolves"]
        },
        {
          label: "Semidynamic",
          rule: "The physical world stays unchanged while thinking, but the agent's performance score decays over time (e.g., via a game clock).",
          keywords: ["semidynamic", "semi-dynamic", "chess clock", "timer", "time penalty", "clock ticks", "deadline score"]
        }
      ]
    },
    {
      id: "continuity",
      name: "Discrete vs. Continuous",
      options: ["Discrete", "Continuous"],
      defaultLabel: "Continuous",
      defaultAssumption:
        "State/action representation was unspecified; assumed Continuous because physical time and space are continuous unless explicitly quantized.",
      rubric: [
        {
          label: "Discrete",
          rule: "State space, time steps, percepts, and actions consist of finite or countably distinct values.",
          keywords: ["discrete", "grid", "squares", "board", "finite actions", "letters", "turn-based", "cells", "countable"]
        },
        {
          label: "Continuous",
          rule: "Time, spatial coordinates, perceptions, or control actions vary smoothly over real-valued intervals.",
          keywords: ["continuous", "continuously", "steering angle", "velocity", "throttle", "real-valued", "smooth", "analog", "coordinates", "sensor stream", "vital sign streams"]
        }
      ]
    }
  ],

  presets: {
    chess: {
      id: "chess",
      title: "Chess (with Clock)",
      domain: "Classical two-player perfect-information strategy game (Russell & Norvig AIMA benchmark).",
      description:
        "Two players alternate legal moves on an 8×8 board with all piece positions and game rules visible, governed by a tournament chess clock.",
      caveat:
        "Without a clock, Static vs. Dynamic shifts from Semidynamic to Static. Determinism is labeled Strategic when modeling the opponent as an adversarial agent.",
      diagnostic: {
        status: "clean",
        tag: "Documented Answer Key",
        summary: "Fully specified benchmark environment from AIMA Chapter 2.",
        notes: [
          "Clock inclusion makes time affect score without moving pieces during thought (Semidynamic).",
          "Opponent unpredictability is strategic rather than random stochastic noise."
        ]
      },
      classifications: {
        observability: {
          label: "Fully Observable",
          source: "Answer Key",
          justification:
            "Every piece's position, turn order, and castling/draw state are completely visible to both players without hidden information.",
          steps: [
            "Check sensor/perception scope: full 8×8 board state is directly observable.",
            "Rule applied: complete relevant state accessible → Fully Observable."
          ]
        },
        determinism: {
          label: "Strategic",
          source: "Answer Key",
          justification:
            "Board transitions for any chosen move are exact, and the only uncertainty comes from the opposing player's deliberate counter-moves.",
          steps: [
            "Check randomness: no dice, noise, or probabilistic outcomes.",
            "Check multi-agent interaction: adversarial opponent chooses moves → Strategic (deterministic per ply)."
          ]
        },
        episodic: {
          label: "Sequential",
          source: "Answer Key",
          justification:
            "Each move permanently reshapes material balance, pawn structure, and tactical threats for all subsequent turns.",
          steps: [
            "Check inter-step dependency: early opening moves constrain endgame possibilities.",
            "Rule applied: current choice affects future states → Sequential."
          ]
        },
        dynamics: {
          label: "Semidynamic",
          source: "Answer Key",
          justification:
            "The board remains frozen while a player thinks, but the tournament clock counts down and penalizes slow deliberation.",
          steps: [
            "Check world state during deliberation: pieces do not move on their own.",
            "Check score/time coupling: active clock degrades remaining time budget → Semidynamic."
          ]
        },
        continuity: {
          label: "Discrete",
          source: "Answer Key",
          justification:
            "There are finite squares (64), finite piece types, discrete half-moves, and a finite set of legal moves per position.",
          steps: [
            "Check state/action space: quantized board coordinates and discrete turn actions.",
            "Rule applied: countable states and actions → Discrete."
          ]
        }
      }
    },

    driving: {
      id: "driving",
      title: "Autonomous Driving",
      domain: "Real-world robotics & cyber-physical navigation in mixed urban/highway traffic.",
      description:
        "A self-driving vehicle navigates public roads using cameras, LiDAR, radar, and GPS while sharing lanes with pedestrians, cyclists, and human drivers.",
      caveat:
        "Even high-definition maps cannot eliminate blind spots, weather degradation, or sudden maneuvers by external traffic participants.",
      diagnostic: {
        status: "clean",
        tag: "Documented Answer Key",
        summary: "Canonical partially observable, stochastic, dynamic, continuous environment.",
        notes: [
          "Uncertainty stems from both occluded sensors and unpredictable human/weather behavior.",
          "Physical vehicle kinematics require continuous control over steering and acceleration."
        ]
      },
      classifications: {
        observability: {
          label: "Partially Observable",
          source: "Answer Key",
          justification:
            "Sensors suffer from occlusions around corners/trucks, rain or glare noise, and cannot directly read other drivers' intentions.",
          steps: [
            "Check perception limits: occluded vehicles, sensor noise, hidden intent.",
            "Rule applied: incomplete state access → Partially Observable."
          ]
        },
        determinism: {
          label: "Stochastic",
          source: "Answer Key",
          justification:
            "Road friction, tire slip, pedestrian crossings, and traffic behavior introduce non-deterministic physical and behavioral uncertainty.",
          steps: [
            "Check outcome certainty: identical steering/throttle commands can yield different trajectories on wet asphalt.",
            "Rule applied: probabilistic/unpredictable transitions → Stochastic."
          ]
        },
        episodic: {
          label: "Sequential",
          source: "Answer Key",
          justification:
            "Current speed, lane choice, and braking directly dictate future stopping distances, collision risk, and route feasibility.",
          steps: [
            "Check horizon dependency: vehicle momentum and lane position carry forward.",
            "Rule applied: actions affect future states → Sequential."
          ]
        },
        dynamics: {
          label: "Dynamic",
          source: "Answer Key",
          justification:
            "Surrounding vehicles, traffic lights, and pedestrians keep moving continuously while the planner computes its next control cycle.",
          steps: [
            "Check world change during compute: environment evolves in real time.",
            "Rule applied: independent state changes during deliberation → Dynamic."
          ]
        },
        continuity: {
          label: "Continuous",
          source: "Answer Key",
          justification:
            "Position, velocity, yaw angle, steering wheel angle, and brake/throttle pressure vary smoothly over continuous real intervals.",
          steps: [
            "Check state & control representation: real-valued kinematics and continuous time.",
            "Rule applied: continuous states, percepts, and actions → Continuous."
          ]
        }
      }
    },

    crossword: {
      id: "crossword",
      title: "Crossword Puzzle",
      domain: "Single-agent constraint satisfaction & word search puzzle.",
      description:
        "A solver fills intersecting across and down letter cells in a fixed newspaper crossword grid using printed clues and a standard alphabet.",
      caveat:
        "Assumes a classic single-player untimed puzzle; adding a competitive speed-solving timer would shift Static to Semidynamic.",
      diagnostic: {
        status: "clean",
        tag: "Documented Answer Key",
        summary: "Assumed untimed single-agent puzzle with complete grid visibility.",
        notes: [
          "Crossword clues may require external vocabulary knowledge, but the puzzle state itself is fully visible."
        ]
      },
      classifications: {
        observability: {
          label: "Fully Observable",
          source: "Answer Key",
          justification:
            "The entire grid geometry, black squares, filled letters, and all clues are visible to the solver from the very first step.",
          steps: [
            "Check puzzle state visibility: no hidden cells or concealed clues.",
            "Rule applied: full problem state accessible → Fully Observable."
          ]
        },
        determinism: {
          label: "Deterministic",
          source: "Answer Key",
          justification:
            "Writing a letter into a cell updates the grid deterministically with zero randomness or adversarial interference.",
          steps: [
            "Check transition rules: placing letter X in cell (r,c) always yields the exact expected grid.",
            "Rule applied: single-agent exact transitions → Deterministic."
          ]
        },
        episodic: {
          label: "Sequential",
          source: "Answer Key",
          justification:
            "Every word entered constrains the shared intersecting letters for perpendicular clues across the rest of the puzzle.",
          steps: [
            "Check coupling between moves: across words restrict down words.",
            "Rule applied: earlier entries constrain future choices → Sequential."
          ]
        },
        dynamics: {
          label: "Static",
          source: "Answer Key",
          justification:
            "Under the standard untimed model, clues and grid cells remain completely stationary while the solver thinks.",
          steps: [
            "Check time progression: no clock penalty or shifting clues.",
            "Rule applied: environment unchanged during deliberation → Static."
          ]
        },
        continuity: {
          label: "Discrete",
          source: "Answer Key",
          justification:
            "The puzzle consists of finitely many grid squares and a discrete 26-letter alphabet.",
          steps: [
            "Check state/action domains: integer cell indices and finite character set.",
            "Rule applied: finite discrete elements → Discrete."
          ]
        }
      }
    },

    vacuum: {
      id: "vacuum",
      title: "Vacuum World (Stated Model)",
      domain: "Canonical AIMA two-location reflex/planning agent model.",
      description:
        "A cleaning robot operates across two discrete squares (A and B), perceiving both locations' dirt status and executing Left, Right, or Suck with reliable actuators.",
      caveat:
        "This follows the stated basic AIMA model. Variants with local-only dirt sensors become Partially Observable, and faulty suction becomes Stochastic.",
      diagnostic: {
        status: "clean",
        tag: "Documented Answer Key",
        summary: "Classified strictly per the stated deterministic, global-sensor two-square model.",
        notes: [
          "Model assumptions matter: changing sensor range or dirt regeneration flips Observability and Determinism."
        ]
      },
      classifications: {
        observability: {
          label: "Fully Observable",
          source: "Answer Key",
          justification:
            "In the stated standard model, the agent's percept reports both its current square and whether every square is Clean or Dirty.",
          steps: [
            "Check stated percept model: global square status is provided.",
            "Rule applied: complete environment state observed → Fully Observable."
          ]
        },
        determinism: {
          label: "Deterministic",
          source: "Answer Key",
          justification:
            "Suck reliably cleans the current square, and Left/Right reliably move to the target square in the stated model.",
          steps: [
            "Check actuator model: zero failure probability or spontaneous re-soiling.",
            "Rule applied: exact predictable state transitions → Deterministic."
          ]
        },
        episodic: {
          label: "Sequential",
          source: "Answer Key",
          justification:
            "Cleaning square A alters the future world state so subsequent actions need only address square B.",
          steps: [
            "Check state persistence: cleaned squares stay clean for future steps.",
            "Rule applied: actions affect future decisions → Sequential."
          ]
        },
        dynamics: {
          label: "Static",
          source: "Answer Key",
          justification:
            "Dirt does not spontaneously appear or migrate while the vacuum agent chooses its next action.",
          steps: [
            "Check exogenous events: world waits during agent decision cycle.",
            "Rule applied: unchanged state during deliberation → Static."
          ]
        },
        continuity: {
          label: "Discrete",
          source: "Answer Key",
          justification:
            "States are finite combinations of {Location A, Location B} × {Clean, Dirty} with three discrete actions.",
          steps: [
            "Check state cardinality: 8 total states and 3 atomic actions.",
            "Rule applied: finite state and action spaces → Discrete."
          ]
        }
      }
    },

    ambiguous: {
      id: "ambiguous",
      title: "Ambiguous Scenario (Warehouse Drone)",
      domain: "Underspecified & conflicting multi-factor operational specification.",
      description:
        "An automated warehouse agent operates along numbered shelf aisles with occasional LiDAR dropouts, moving human pickers, and a turn-based dispatch queue—without specifying whether action timing or coordinates are continuous.",
      caveat:
        "Demonstrates how underspecified constraints and conflicting cues ('turn-based dispatch' vs. 'moving human pickers') are resolved via explicit assumptions.",
      diagnostic: {
        status: "warning",
        tag: "Ambiguity & Conflict Detected",
        summary: "2 conflicting cues and 1 underspecified axis resolved using explicit conservative assumptions.",
        notes: [
          "Conflict (Static vs. Dynamic): 'turn-based dispatch' implies Static/Discrete steps, while 'moving human pickers' implies Dynamic real-time motion. Assumed Dynamic for physical safety.",
          "Underspecified (Discrete vs. Continuous): 'numbered shelf aisles' suggests Discrete topology, but drone flight/LiDAR kinematics are unspecified. Assumed Continuous physical motion over discrete aisle IDs.",
          "Uncertain Multi-Agent Model (Determinism): Human pickers could be modeled as Stochastic noise or Strategic agents; assumed Stochastic since pickers follow independent tasks rather than adversarial play."
        ]
      },
      classifications: {
        observability: {
          label: "Partially Observable",
          source: "Matched + Assumed",
          justification:
            "Occasional LiDAR dropouts and shelf occlusions hide aisle state behind racks, preventing full-state visibility.",
          steps: [
            "Detected text cue: 'occasional LiDAR dropouts'.",
            "Assumption: shelf geometry blocks line-of-sight → Partially Observable."
          ]
        },
        determinism: {
          label: "Stochastic",
          source: "Assumption Applied",
          justification:
            "Moving human pickers and sensor/actuator drift create unpredictable state transitions that are non-adversarial.",
          steps: [
            "Conflict check: human workers are external agents, but non-competitive.",
            "Assumption: model human movement as probabilistic disturbances → Stochastic."
          ]
        },
        episodic: {
          label: "Sequential",
          source: "Matched Cue",
          justification:
            "Battery depletion, aisle position, and parcel pickup order carry directly into subsequent dispatch decisions.",
          steps: [
            "Detected navigation/dispatch dependency across steps.",
            "Rule applied: path history affects future states → Sequential."
          ]
        },
        dynamics: {
          label: "Dynamic",
          source: "Conflict Resolved",
          justification:
            "Although dispatch assignments are queued turn-by-turn, human workers physically move in real time while the drone plans.",
          steps: [
            "Conflict detected: 'turn-based dispatch' (Static) vs. 'moving human pickers' (Dynamic).",
            "Safety-first resolution: physical workspace changes mid-plan → Dynamic."
          ]
        },
        continuity: {
          label: "Continuous",
          source: "Assumption Applied",
          justification:
            "Aisle labels are discrete, yet physical drone navigation and velocity control operate in continuous 3D space unless strictly rail-bound.",
          steps: [
            "Conflict/gap: 'numbered shelf aisles' (Discrete) vs. unstated flight control.",
            "Assumption: unquantized drone motion dominates safety modeling → Continuous."
          ]
        }
      }
    }
  },

  sampleCustomText:
    "A medical triage assistant reviews real-time ICU vital sign streams with occasional sensor artifacts. Each patient recommendation affects subsequent lab orders and treatment risk, while patient physiology keeps evolving continuously.",

  quickChips: [
    {
      axisId: "observability",
      axisName: "Observability",
      chips: [
        { label: "Full visibility", target: "Fully Observable" },
        { label: "Partial / noisy sensors", target: "Partially Observable" },
        { label: "Blind / no sensors", target: "Unobservable" }
      ]
    },
    {
      axisId: "determinism",
      axisName: "Predictability",
      chips: [
        { label: "Exact outcomes", target: "Deterministic" },
        { label: "Random / uncertain", target: "Stochastic" },
        { label: "Adversarial opponent", target: "Strategic" }
      ]
    },
    {
      axisId: "episodic",
      axisName: "Multi-step Impact",
      chips: [
        { label: "Independent episodes", target: "Episodic" },
        { label: "Long-term consequences", target: "Sequential" }
      ]
    },
    {
      axisId: "dynamics",
      axisName: "Time Dynamics",
      chips: [
        { label: "World pauses", target: "Static" },
        { label: "World evolves live", target: "Dynamic" },
        { label: "Clock / score ticks", target: "Semidynamic" }
      ]
    },
    {
      axisId: "continuity",
      axisName: "State / Action Continuity",
      chips: [
        { label: "Finite / discrete steps", target: "Discrete" },
        { label: "Continuous values", target: "Continuous" }
      ]
    }
  ]
};
