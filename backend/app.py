import json
import os
import re
import sqlite3
from datetime import datetime, timezone
from flask import Flask, jsonify, request, send_from_directory

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(BASE_DIR)
DB_PATH = os.path.join(BASE_DIR, "environments.db")

app = Flask(__name__, static_folder=None)

DIMENSIONS = [
    {
        "id": "observability",
        "name": "Observability",
        "options": ["Fully Observable", "Partially Observable", "Unobservable"],
        "defaultLabel": "Partially Observable",
        "defaultAssumption": (
            "No explicit sensor scope was provided; assumed Partially Observable because "
            "real-world agents typically face noise, occlusion, or hidden state."
        ),
        "rubric": [
            {
                "label": "Fully Observable",
                "rule": "Sensors give access to the complete state of the environment relevant to the choice of action at every point in time.",
                "keywords": [
                    "fully observable",
                    "full visibility",
                    "complete state",
                    "entire board",
                    "entire grid",
                    "perfect information",
                    "no hidden",
                    "all squares visible",
                    "visible at all times",
                    "all positions visible",
                    "sees everything",
                ],
            },
            {
                "label": "Partially Observable",
                "rule": "Sensors are noisy, limited in range, occluded, or miss hidden variables (e.g., other agents' internal plans or off-camera obstacles).",
                "keywords": [
                    "partially observable",
                    "partial",
                    "noisy",
                    "noisy sensor",
                    "occlusion",
                    "occluded",
                    "blocked",
                    "blind spot",
                    "fog",
                    "hidden card",
                    "hidden state",
                    "local view",
                    "dropouts",
                    "limited sensor",
                    "uncertain perception",
                    "artifacts",
                ],
            },
            {
                "label": "Unobservable",
                "rule": "The agent has no sensors at all and must act purely on prior knowledge or open-loop plans.",
                "keywords": [
                    "unobservable",
                    "no sensors",
                    "blind",
                    "zero feedback",
                    "sensorless",
                    "open-loop",
                ],
            },
        ],
    },
    {
        "id": "determinism",
        "name": "Determinism",
        "options": ["Deterministic", "Stochastic", "Strategic"],
        "defaultLabel": "Stochastic",
        "defaultAssumption": (
            "Transition predictability was underspecified; assumed Stochastic to account for "
            "unmodeled noise or external disturbances."
        ),
        "rubric": [
            {
                "label": "Deterministic",
                "rule": "The next state is completely determined by the current state and the single agent's executed action.",
                "keywords": [
                    "deterministic",
                    "exact outcome",
                    "predictable",
                    "no randomness",
                    "fixed rules",
                    "guaranteed transition",
                ],
            },
            {
                "label": "Stochastic",
                "rule": "Transitions involve randomness, physical uncertainty, sensor/actuator noise, or unpredictable exogenous events.",
                "keywords": [
                    "stochastic",
                    "non-deterministic",
                    "nondeterministic",
                    "unpredictable",
                    "random",
                    "probabilistic",
                    "uncertain",
                    "weather",
                    "wind",
                    "wind gusts",
                    "crowded",
                    "traffic",
                    "noise",
                    "slippery",
                    "breakdown",
                    "chance",
                    "dice",
                    "risk",
                ],
            },
            {
                "label": "Strategic",
                "rule": "The environment is deterministic except for the actions of other rational/adversarial agents (e.g., board games).",
                "keywords": [
                    "strategic",
                    "opponent",
                    "adversarial",
                    "two-player",
                    "turn-taking rival",
                    "game against",
                    "competing agent",
                ],
            },
        ],
    },
    {
        "id": "episodic",
        "name": "Episodic vs. Sequential",
        "options": ["Episodic", "Sequential"],
        "defaultLabel": "Sequential",
        "defaultAssumption": (
            "Temporal dependency was not stated; assumed Sequential since most decision tasks "
            "carry state across actions."
        ),
        "rubric": [
            {
                "label": "Episodic",
                "rule": "Experience divides into atomic episodes; the current decision does not affect future episodes.",
                "keywords": [
                    "episodic",
                    "independent episode",
                    "one-shot",
                    "single image",
                    "stateless",
                    "defective part",
                    "per-item classification",
                    "no future impact",
                ],
            },
            {
                "label": "Sequential",
                "rule": "The current decision affects future states, available options, or long-term rewards.",
                "keywords": [
                    "sequential",
                    "multi-step",
                    "long-term",
                    "future state",
                    "affects future",
                    "future safety",
                    "planning",
                    "navigation",
                    "navigates",
                    "trajectory",
                    "intersecting",
                    "cumulative",
                    "turn-by-turn",
                    "in turns",
                    "subsequent",
                ],
            },
        ],
    },
    {
        "id": "dynamics",
        "name": "Static vs. Dynamic",
        "options": ["Static", "Dynamic", "Semidynamic"],
        "defaultLabel": "Dynamic",
        "defaultAssumption": (
            "World progression during deliberation was omitted; assumed Dynamic as real-time "
            "constraints cannot be safely ruled out."
        ),
        "rubric": [
            {
                "label": "Static",
                "rule": "The environment does not change while the agent is deliberating, and performance does not decay with thinking time.",
                "keywords": [
                    "static",
                    "world pauses",
                    "does not change",
                    "only changes when",
                    "untimed",
                    "no time pressure",
                    "stationary",
                ],
            },
            {
                "label": "Dynamic",
                "rule": "The environment continues changing independently while the agent computes its next action.",
                "keywords": [
                    "dynamic",
                    "real-time",
                    "real time",
                    "evolving",
                    "moving traffic",
                    "move on their own",
                    "changing wind",
                    "pedestrians",
                    "live market",
                    "continuous change",
                    "world evolves",
                ],
            },
            {
                "label": "Semidynamic",
                "rule": "The physical world stays unchanged while thinking, but the agent's performance score decays over time (e.g., via a game clock).",
                "keywords": [
                    "semidynamic",
                    "semi-dynamic",
                    "chess clock",
                    "timer",
                    "time penalty",
                    "clock ticks",
                    "deadline score",
                ],
            },
        ],
    },
    {
        "id": "continuity",
        "name": "Discrete vs. Continuous",
        "options": ["Discrete", "Continuous"],
        "defaultLabel": "Continuous",
        "defaultAssumption": (
            "State/action representation was unspecified; assumed Continuous because physical time "
            "and space are continuous unless explicitly quantized."
        ),
        "rubric": [
            {
                "label": "Discrete",
                "rule": "State space, time steps, percepts, and actions consist of finite or countably distinct values.",
                "keywords": [
                    "discrete",
                    "grid",
                    "squares",
                    "board",
                    "finite actions",
                    "letters",
                    "turn-based",
                    "cells",
                    "countable",
                ],
            },
            {
                "label": "Continuous",
                "rule": "Time, spatial coordinates, perceptions, or control actions vary smoothly over real-valued intervals.",
                "keywords": [
                    "continuous",
                    "continuously",
                    "steering angle",
                    "velocity",
                    "throttle",
                    "real-valued",
                    "smooth",
                    "analog",
                    "coordinates",
                    "sensor stream",
                    "vital sign streams",
                ],
            },
        ],
    },
]

PRESETS = {
    "chess": {
        "id": "chess",
        "title": "Chess (with Clock)",
        "domain": "Classical two-player perfect-information strategy game (Russell & Norvig AIMA benchmark).",
        "description": "Two players alternate legal moves on an 8x8 board with all piece positions and game rules visible, governed by a tournament chess clock.",
        "caveat": "Without a clock, Static vs. Dynamic shifts from Semidynamic to Static. Determinism is labeled Strategic when modeling the opponent as an adversarial agent.",
        "diagnostic": {
            "status": "clean",
            "tag": "Documented Answer Key",
            "summary": "Fully specified benchmark environment from AIMA Chapter 2.",
            "notes": [
                "Clock inclusion makes time affect score without moving pieces during thought (Semidynamic).",
                "Opponent unpredictability is strategic rather than random stochastic noise.",
            ],
        },
        "classifications": {
            "observability": {
                "label": "Fully Observable",
                "source": "Answer Key",
                "justification": "Every piece's position, turn order, and castling/draw state are completely visible to both players without hidden information.",
                "steps": [
                    "Check sensor/perception scope: full 8x8 board state is directly observable.",
                    "Rule applied: complete relevant state accessible -> Fully Observable.",
                ],
            },
            "determinism": {
                "label": "Strategic",
                "source": "Answer Key",
                "justification": "Board transitions for any chosen move are exact, and the only uncertainty comes from the opposing player's deliberate counter-moves.",
                "steps": [
                    "Check randomness: no dice, noise, or probabilistic outcomes.",
                    "Check multi-agent interaction: adversarial opponent chooses moves -> Strategic (deterministic per ply).",
                ],
            },
            "episodic": {
                "label": "Sequential",
                "source": "Answer Key",
                "justification": "Each move permanently reshapes material balance, pawn structure, and tactical threats for all subsequent turns.",
                "steps": [
                    "Check inter-step dependency: early opening moves constrain endgame possibilities.",
                    "Rule applied: current choice affects future states -> Sequential.",
                ],
            },
            "dynamics": {
                "label": "Semidynamic",
                "source": "Answer Key",
                "justification": "The board remains frozen while a player thinks, but the tournament clock counts down and penalizes slow deliberation.",
                "steps": [
                    "Check world state during deliberation: pieces do not move on their own.",
                    "Check score/time coupling: active clock degrades remaining time budget -> Semidynamic.",
                ],
            },
            "continuity": {
                "label": "Discrete",
                "source": "Answer Key",
                "justification": "There are finite squares (64), finite piece types, discrete half-moves, and a finite set of legal moves per position.",
                "steps": [
                    "Check state/action space: quantized board coordinates and discrete turn actions.",
                    "Rule applied: countable states and actions -> Discrete.",
                ],
            },
        },
    },
    "driving": {
        "id": "driving",
        "title": "Autonomous Driving",
        "domain": "Real-world robotics & cyber-physical navigation in mixed urban/highway traffic.",
        "description": "A self-driving vehicle navigates public roads using cameras, LiDAR, radar, and GPS while sharing lanes with pedestrians, cyclists, and human drivers.",
        "caveat": "Even high-definition maps cannot eliminate blind spots, weather degradation, or sudden maneuvers by external traffic participants.",
        "diagnostic": {
            "status": "clean",
            "tag": "Documented Answer Key",
            "summary": "Canonical partially observable, stochastic, dynamic, continuous environment.",
            "notes": [
                "Uncertainty stems from both occluded sensors and unpredictable human/weather behavior.",
                "Physical vehicle kinematics require continuous control over steering and acceleration.",
            ],
        },
        "classifications": {
            "observability": {
                "label": "Partially Observable",
                "source": "Answer Key",
                "justification": "Sensors suffer from occlusions around corners/trucks, rain or glare noise, and cannot directly read other drivers' intentions.",
                "steps": [
                    "Check perception limits: occluded vehicles, sensor noise, hidden intent.",
                    "Rule applied: incomplete state access -> Partially Observable.",
                ],
            },
            "determinism": {
                "label": "Stochastic",
                "source": "Answer Key",
                "justification": "Road friction, tire slip, pedestrian crossings, and traffic behavior introduce non-deterministic physical and behavioral uncertainty.",
                "steps": [
                    "Check outcome certainty: identical steering/throttle commands can yield different trajectories on wet asphalt.",
                    "Rule applied: probabilistic/unpredictable transitions -> Stochastic.",
                ],
            },
            "episodic": {
                "label": "Sequential",
                "source": "Answer Key",
                "justification": "Current speed, lane choice, and braking directly dictate future stopping distances, collision risk, and route feasibility.",
                "steps": [
                    "Check horizon dependency: vehicle momentum and lane position carry forward.",
                    "Rule applied: actions affect future states -> Sequential.",
                ],
            },
            "dynamics": {
                "label": "Dynamic",
                "source": "Answer Key",
                "justification": "Surrounding vehicles, traffic lights, and pedestrians keep moving continuously while the planner computes its next control cycle.",
                "steps": [
                    "Check world change during compute: environment evolves in real time.",
                    "Rule applied: independent state changes during deliberation -> Dynamic.",
                ],
            },
            "continuity": {
                "label": "Continuous",
                "source": "Answer Key",
                "justification": "Position, velocity, yaw angle, steering wheel angle, and brake/throttle pressure vary smoothly over continuous real intervals.",
                "steps": [
                    "Check state & control representation: real-valued kinematics and continuous time.",
                    "Rule applied: continuous states, percepts, and actions -> Continuous.",
                ],
            },
        },
    },
    "crossword": {
        "id": "crossword",
        "title": "Crossword Puzzle",
        "domain": "Single-agent constraint satisfaction & word search puzzle.",
        "description": "A solver fills intersecting across and down letter cells in a fixed newspaper crossword grid using printed clues and a standard alphabet.",
        "caveat": "Assumes a classic single-player untimed puzzle; adding a competitive speed-solving timer would shift Static to Semidynamic.",
        "diagnostic": {
            "status": "clean",
            "tag": "Documented Answer Key",
            "summary": "Assumed untimed single-agent puzzle with complete grid visibility.",
            "notes": [
                "Crossword clues may require external vocabulary knowledge, but the puzzle state itself is fully visible."
            ],
        },
        "classifications": {
            "observability": {
                "label": "Fully Observable",
                "source": "Answer Key",
                "justification": "The entire grid geometry, black squares, filled letters, and all clues are visible to the solver from the very first step.",
                "steps": [
                    "Check puzzle state visibility: no hidden cells or concealed clues.",
                    "Rule applied: full problem state accessible -> Fully Observable.",
                ],
            },
            "determinism": {
                "label": "Deterministic",
                "source": "Answer Key",
                "justification": "Writing a letter into a cell updates the grid deterministically with zero randomness or adversarial interference.",
                "steps": [
                    "Check transition rules: placing letter X in cell (r,c) always yields the exact expected grid.",
                    "Rule applied: single-agent exact transitions -> Deterministic.",
                ],
            },
            "episodic": {
                "label": "Sequential",
                "source": "Answer Key",
                "justification": "Every word entered constrains the shared intersecting letters for perpendicular clues across the rest of the puzzle.",
                "steps": [
                    "Check coupling between moves: across words restrict down words.",
                    "Rule applied: earlier entries constrain future choices -> Sequential.",
                ],
            },
            "dynamics": {
                "label": "Static",
                "source": "Answer Key",
                "justification": "Under the standard untimed model, clues and grid cells remain completely stationary while the solver thinks.",
                "steps": [
                    "Check time progression: no clock penalty or shifting clues.",
                    "Rule applied: environment unchanged during deliberation -> Static.",
                ],
            },
            "continuity": {
                "label": "Discrete",
                "source": "Answer Key",
                "justification": "The puzzle consists of finitely many grid squares and a discrete 26-letter alphabet.",
                "steps": [
                    "Check state/action domains: integer cell indices and finite character set.",
                    "Rule applied: finite discrete elements -> Discrete.",
                ],
            },
        },
    },
    "vacuum": {
        "id": "vacuum",
        "title": "Vacuum World (Stated Model)",
        "domain": "Canonical AIMA two-location reflex/planning agent model.",
        "description": "A cleaning robot operates across two discrete squares (A and B), perceiving both locations' dirt status and executing Left, Right, or Suck with reliable actuators.",
        "caveat": "This follows the stated basic AIMA model. Variants with local-only dirt sensors become Partially Observable, and faulty suction becomes Stochastic.",
        "diagnostic": {
            "status": "clean",
            "tag": "Documented Answer Key",
            "summary": "Classified strictly per the stated deterministic, global-sensor two-square model.",
            "notes": [
                "Model assumptions matter: changing sensor range or dirt regeneration flips Observability and Determinism."
            ],
        },
        "classifications": {
            "observability": {
                "label": "Fully Observable",
                "source": "Answer Key",
                "justification": "In the stated standard model, the agent's percept reports both its current square and whether every square is Clean or Dirty.",
                "steps": [
                    "Check stated percept model: global square status is provided.",
                    "Rule applied: complete environment state observed -> Fully Observable.",
                ],
            },
            "determinism": {
                "label": "Deterministic",
                "source": "Answer Key",
                "justification": "Suck reliably cleans the current square, and Left/Right reliably move to the target square in the stated model.",
                "steps": [
                    "Check actuator model: zero failure probability or spontaneous re-soiling.",
                    "Rule applied: exact predictable state transitions -> Deterministic.",
                ],
            },
            "episodic": {
                "label": "Sequential",
                "source": "Answer Key",
                "justification": "Cleaning square A alters the future world state so subsequent actions need only address square B.",
                "steps": [
                    "Check state persistence: cleaned squares stay clean for future steps.",
                    "Rule applied: actions affect future decisions -> Sequential.",
                ],
            },
            "dynamics": {
                "label": "Static",
                "source": "Answer Key",
                "justification": "Dirt does not spontaneously appear or migrate while the vacuum agent chooses its next action.",
                "steps": [
                    "Check exogenous events: world waits during agent decision cycle.",
                    "Rule applied: unchanged state during deliberation -> Static.",
                ],
            },
            "continuity": {
                "label": "Discrete",
                "source": "Answer Key",
                "justification": "States are finite combinations of {Location A, Location B} x {Clean, Dirty} with three discrete actions.",
                "steps": [
                    "Check state cardinality: 8 total states and 3 atomic actions.",
                    "Rule applied: finite state and action spaces -> Discrete.",
                ],
            },
        },
    },
    "ambiguous": {
        "id": "ambiguous",
        "title": "Ambiguous Scenario (Warehouse Drone)",
        "domain": "Underspecified & conflicting multi-factor operational specification.",
        "description": "An automated warehouse agent operates along numbered shelf aisles with occasional LiDAR dropouts, moving human pickers, and a turn-based dispatch queue—without specifying whether action timing or coordinates are continuous.",
        "caveat": "Demonstrates how underspecified constraints and conflicting cues ('turn-based dispatch' vs. 'moving human pickers') are resolved via explicit assumptions.",
        "diagnostic": {
            "status": "warning",
            "tag": "Ambiguity & Conflict Detected",
            "summary": "2 conflicting cues and 1 underspecified axis resolved using explicit conservative assumptions.",
            "notes": [
                "Conflict (Static vs. Dynamic): 'turn-based dispatch' implies Static/Discrete steps, while 'moving human pickers' implies Dynamic real-time motion. Assumed Dynamic for physical safety.",
                "Underspecified (Discrete vs. Continuous): 'numbered shelf aisles' suggests Discrete topology, but drone flight/LiDAR kinematics are unspecified. Assumed Continuous physical motion over discrete aisle IDs.",
                "Uncertain Multi-Agent Model (Determinism): Human pickers could be modeled as Stochastic noise or Strategic agents; assumed Stochastic since pickers follow independent tasks rather than adversarial play.",
            ],
        },
        "classifications": {
            "observability": {
                "label": "Partially Observable",
                "source": "Matched + Assumed",
                "justification": "Occasional LiDAR dropouts and shelf occlusions hide aisle state behind racks, preventing full-state visibility.",
                "steps": [
                    "Detected text cue: 'occasional LiDAR dropouts'.",
                    "Assumption: shelf geometry blocks line-of-sight -> Partially Observable.",
                ],
            },
            "determinism": {
                "label": "Stochastic",
                "source": "Assumption Applied",
                "justification": "Moving human pickers and sensor/actuator drift create unpredictable state transitions that are non-adversarial.",
                "steps": [
                    "Conflict check: human workers are external agents, but non-competitive.",
                    "Assumption: model human movement as probabilistic disturbances -> Stochastic.",
                ],
            },
            "episodic": {
                "label": "Sequential",
                "source": "Matched Cue",
                "justification": "Battery depletion, aisle position, and parcel pickup order carry directly into subsequent dispatch decisions.",
                "steps": [
                    "Detected navigation/dispatch dependency across steps.",
                    "Rule applied: path history affects future states -> Sequential.",
                ],
            },
            "dynamics": {
                "label": "Dynamic",
                "source": "Conflict Resolved",
                "justification": "Although dispatch assignments are queued turn-by-turn, human workers physically move in real time while the drone plans.",
                "steps": [
                    "Conflict detected: 'turn-based dispatch' (Static) vs. 'moving human pickers' (Dynamic).",
                    "Safety-first resolution: physical workspace changes mid-plan -> Dynamic.",
                ],
            },
            "continuity": {
                "label": "Continuous",
                "source": "Assumption Applied",
                "justification": "Aisle labels are discrete, yet physical drone navigation and velocity control operate in continuous 3D space unless strictly rail-bound.",
                "steps": [
                    "Conflict/gap: 'numbered shelf aisles' (Discrete) vs. unstated flight control.",
                    "Assumption: unquantized drone motion dominates safety modeling -> Continuous.",
                ],
            },
        },
    },
}


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                description TEXT NOT NULL,
                hints_json TEXT NOT NULL,
                ambiguity_check INTEGER NOT NULL,
                matched_count INTEGER NOT NULL,
                diagnostic_json TEXT NOT NULL,
                result_json TEXT NOT NULL
            )
            """
        )
        conn.commit()


def keyword_matches(text, keyword):
    pattern = r"(?<![a-z-])" + re.escape(keyword) + r"(?![a-z-])"
    return re.search(pattern, text) is not None


def evaluate_environment(raw_text, hints, ambiguity_check):
    normalized = (raw_text or "").strip().lower()
    hints = hints or {}
    classifications = {}
    conflicts = []
    missing_axes = []
    matched_count = 0

    for dim in DIMENSIONS:
        dim_id = dim["id"]
        hint_choice = hints.get(dim_id)
        text_matches = []

        for rule in dim["rubric"]:
            hits = [kw for kw in rule["keywords"] if keyword_matches(normalized, kw)]
            if hits:
                text_matches.append({"label": rule["label"], "hits": hits, "rule": rule["rule"]})

        steps = []
        if hint_choice and text_matches:
            conflicting = [m for m in text_matches if m["label"] != hint_choice]
            if conflicting:
                hit_str = "; ".join(f"{c['label']} ({', '.join(c['hits'])})" for c in conflicting)
                conflicts.append(
                    f"{dim['name']}: Hint \"{hint_choice}\" overrides conflicting text cues for {hit_str}."
                )
                source = "Conflict Resolved"
                steps.append(f"Explicit attribute toggle selected: {hint_choice}.")
                steps.append(f"Conflicting text cues detected: {hit_str}.")
                steps.append("Priority rule applied: explicit attribute toggle overrides text heuristic.")
                justification = (
                    f"Assigned {hint_choice} from explicit attribute toggle, overriding conflicting "
                    f"text cues ({hit_str})."
                )
            else:
                all_hits = [h for m in text_matches for h in m["hits"]]
                source = "Toggle + Text"
                steps.append(f"Explicit attribute toggle selected: {hint_choice}.")
                steps.append(f"Corroborated by text cues: \"{', '.join(all_hits)}\".")
                justification = (
                    f"Both the selected attribute toggle and text cues (\"{', '.join(all_hits)}\") "
                    f"confirm {hint_choice}."
                )
            final_label = hint_choice
            matched_count += 1
        elif hint_choice:
            final_label = hint_choice
            source = "Quick Toggle"
            matched_count += 1
            steps.append(f"Explicit attribute toggle selected: {hint_choice}.")
            steps.append("Classified directly from user-specified constraint.")
            justification = f"Assigned {hint_choice} directly from the selected quick attribute toggle."
        elif len(text_matches) == 1:
            match = text_matches[0]
            final_label = match["label"]
            source = "Matched Text"
            matched_count += 1
            steps.append(f"Matched keywords: \"{', '.join(match['hits'])}\".")
            steps.append(f"Rule applied: {match['rule']}")
            justification = (
                f"Matched \"{', '.join(match['hits'])}\" in the scenario description, "
                f"satisfying {final_label}."
            )
        elif len(text_matches) > 1:
            sorted_matches = sorted(text_matches, key=lambda m: len(m["hits"]), reverse=True)
            if len(sorted_matches[0]["hits"]) > len(sorted_matches[1]["hits"]):
                winner = sorted_matches[0]
            else:
                winner = next(
                    (m for m in sorted_matches if m["label"] == dim["defaultLabel"]),
                    sorted_matches[0],
                )
            final_label = winner["label"]
            source = "Conflict Resolved"
            matched_count += 1
            summary_str = " vs. ".join(f"{m['label']} [{', '.join(m['hits'])}]" for m in text_matches)
            conflicts.append(f"{dim['name']}: Mixed cues ({summary_str}). Resolved to {final_label}.")
            steps.append(f"Conflicting cues detected: {summary_str}.")
            steps.append(f"Conservative tie-break applied -> {final_label}.")
            justification = (
                f"Conflicting cues were detected ({summary_str}); resolved conservatively to {final_label}."
            )
        else:
            missing_axes.append(dim["name"])
            if ambiguity_check:
                final_label = dim["defaultLabel"]
                source = "Default Assumption"
                steps.append("No matching keywords or attribute toggle provided.")
                steps.append(f"Ambiguity / Assumptions ON -> applied {dim['defaultLabel']}.")
                justification = dim["defaultAssumption"]
            else:
                final_label = "Undetermined"
                source = "Needs Spec"
                steps.append("No matching keywords or attribute toggle provided.")
                steps.append("Ambiguity / Assumptions OFF -> marked Undetermined.")
                justification = (
                    f"Insufficient specification for {dim['name']}. Enable Ambiguity / Assumptions "
                    "or select a quick toggle."
                )

        classifications[dim_id] = {
            "label": final_label,
            "source": source,
            "justification": justification,
            "steps": steps,
        }

    is_empty = len(normalized) == 0 and len(hints) == 0
    notes = list(conflicts)
    if missing_axes:
        if ambiguity_check:
            notes.append(
                f"Underspecified axes ({', '.join(missing_axes)}) used conservative AIMA default assumptions."
            )
        else:
            notes.append(f"Underspecified axes ({', '.join(missing_axes)}) were marked Undetermined.")

    if is_empty:
        diagnostic = {
            "status": "warning",
            "tag": "Awaiting Input",
            "summary": "0/5 specified",
            "description": "Describe a custom scenario or pick quick attribute toggles to evaluate all five dimensions.",
            "notes": notes,
        }
    elif conflicts or missing_axes:
        diagnostic = {
            "status": "warning",
            "tag": "Ambiguity / Conflict Detected" if conflicts else "Assumptions Applied",
            "summary": f"{matched_count}/5 specified",
            "description": (
                "Conflicting signals were detected and resolved using explicit priority rules."
                if conflicts
                else "Missing signals were handled according to the Ambiguity / Assumptions toggle."
            ),
            "notes": notes,
        }
    else:
        diagnostic = {
            "status": "clean",
            "tag": "Complete Specification",
            "summary": "5/5 specified",
            "description": "All five dimensions matched clear textual cues or quick toggles with zero conflicts.",
            "notes": [],
        }

    return {
        "title": "Custom Environment Run",
        "classifications": classifications,
        "diagnostic": diagnostic,
        "matchedCount": matched_count,
    }


def format_export(preset_ids, custom_run=None):
    md_lines = ["# AI-Based Environment Classification Report (Problem Statement 6)", ""]
    txt_lines = ["AI-BASED ENVIRONMENT CLASSIFICATION REPORT (PROBLEM STATEMENT 6)", "=" * 62, ""]

    for idx, pid in enumerate(preset_ids, start=1):
        preset = PRESETS.get(pid)
        if not preset:
            continue
        md_lines.append(f"## {idx}. {preset['title']}")
        md_lines.append(f"- **Description:** {preset['description']}")
        md_lines.append(f"- **Diagnostic:** {preset['diagnostic']['tag']} — {preset['diagnostic']['summary']}")

        txt_lines.append(f"{idx}. {preset['title']}")
        txt_lines.append(f"   Description: {preset['description']}")
        txt_lines.append(f"   Diagnostic: {preset['diagnostic']['tag']} - {preset['diagnostic']['summary']}")

        for dim in DIMENSIONS:
            c = preset["classifications"][dim["id"]]
            md_lines.append(f"- **{dim['name']}:** `{c['label']}` ({c['source']}) — {c['justification']}")
            txt_lines.append(f"   - {dim['name']}: {c['label']} ({c['source']}) -- {c['justification']}")

        md_lines.append("")
        txt_lines.append("")

    if custom_run and custom_run.get("classifications"):
        desc = custom_run.get("description") or "(No custom text entered; quick toggles/defaults applied)"
        diag = custom_run.get("diagnostic", {})
        assumption_flag = custom_run.get("ambiguity_check", True)

        md_lines.append(f"## {len(preset_ids) + 1}. Custom Classifier Run")
        md_lines.append(f"- **Input:** {desc}")
        md_lines.append(f"- **Ambiguity / Assumptions:** {'Enabled' if assumption_flag else 'Disabled'}")
        md_lines.append(f"- **Diagnostic:** {diag.get('tag', 'Custom')} — {diag.get('description', '')}")

        txt_lines.append(f"{len(preset_ids) + 1}. Custom Classifier Run")
        txt_lines.append(f"   Input: {desc}")
        txt_lines.append(f"   Ambiguity / Assumptions: {'Enabled' if assumption_flag else 'Disabled'}")
        txt_lines.append(f"   Diagnostic: {diag.get('tag', 'Custom')} - {diag.get('description', '')}")

        for dim in DIMENSIONS:
            c = custom_run["classifications"].get(dim["id"], {})
            md_lines.append(
                f"- **{dim['name']}:** `{c.get('label', 'N/A')}` ({c.get('source', '')}) — {c.get('justification', '')}"
            )
            txt_lines.append(
                f"   - {dim['name']}: {c.get('label', 'N/A')} ({c.get('source', '')}) -- {c.get('justification', '')}"
            )

    return "\n".join(md_lines), "\n".join(txt_lines)


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response


@app.route("/api/health", methods=["GET"])
def api_health():
    with get_db() as conn:
        conn.execute("SELECT 1")
        runs_count = conn.execute("SELECT COUNT(*) FROM runs").fetchone()[0]
    return jsonify(
        {
            "status": "ok",
            "database": "connected",
            "db_path": DB_PATH,
            "runs_count": runs_count,
        }
    )


@app.route("/api/presets", methods=["GET"])
def api_presets():
    return jsonify({"dimensions": DIMENSIONS, "presets": PRESETS})


@app.route("/api/classify", methods=["POST", "OPTIONS"])
def api_classify():
    if request.method == "OPTIONS":
        return ("", 204)

    payload = request.get_json(silent=True) or {}
    description = str(payload.get("description", "")).strip()
    raw_hints = payload.get("hints") or {}
    hints = {k: v for k, v in raw_hints.items() if v} if isinstance(raw_hints, dict) else {}
    ambiguity_check = bool(payload.get("ambiguity_check", True))

    if not description and not hints:
        return (
            jsonify(
                {
                    "error": "Please enter a task environment description or select at least one quick attribute toggle.",
                    "code": "EMPTY_INPUT",
                }
            ),
            400,
        )

    evaluation = evaluate_environment(description, hints, ambiguity_check)
    created_at = datetime.now(timezone.utc).isoformat()

    with get_db() as conn:
        cursor = conn.execute(
            """
            INSERT INTO runs (
                created_at, description, hints_json, ambiguity_check,
                matched_count, diagnostic_json, result_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                created_at,
                description,
                json.dumps(hints),
                1 if ambiguity_check else 0,
                evaluation["matchedCount"],
                json.dumps(evaluation["diagnostic"]),
                json.dumps(evaluation["classifications"]),
            ),
        )
        conn.commit()
        run_id = cursor.lastrowid

    return jsonify(
        {
            "id": run_id,
            "created_at": created_at,
            "description": description,
            "hints": hints,
            "ambiguity_check": ambiguity_check,
            **evaluation,
        }
    )


@app.route("/api/history", methods=["GET"])
def api_history():
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, created_at, description, hints_json, ambiguity_check,
                   matched_count, diagnostic_json, result_json
            FROM runs
            ORDER BY id DESC
            LIMIT 25
            """
        ).fetchall()

    runs = []
    for row in rows:
        runs.append(
            {
                "id": row["id"],
                "created_at": row["created_at"],
                "description": row["description"],
                "hints": json.loads(row["hints_json"]),
                "ambiguity_check": bool(row["ambiguity_check"]),
                "matchedCount": row["matched_count"],
                "diagnostic": json.loads(row["diagnostic_json"]),
                "classifications": json.loads(row["result_json"]),
            }
        )
    return jsonify({"runs": runs})


@app.route("/api/export", methods=["POST", "OPTIONS"])
def api_export():
    if request.method == "OPTIONS":
        return ("", 204)

    payload = request.get_json(silent=True) or {}
    preset_ids = payload.get("preset_ids") or ["chess", "driving", "crossword", "vacuum", "ambiguous"]
    custom_run = payload.get("custom_run")
    markdown, text = format_export(preset_ids, custom_run)
    return jsonify({"markdown": markdown, "text": text})


@app.route("/", methods=["GET"])
def serve_index():
    return send_from_directory(PROJECT_DIR, "index.html")


@app.route("/<path:filename>", methods=["GET"])
def serve_static(filename):
    allowed = {"index.html", "styles.css", "app.js", "data.js", "bg.jpg", "bg.png"}
    if filename in allowed and os.path.isfile(os.path.join(PROJECT_DIR, filename)):
        return send_from_directory(PROJECT_DIR, filename)
    return jsonify({"error": "Not found"}), 404


init_db()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
