---
name: codebook
description: "Orthogonal craft operating modes (gemba, tachles, pilpul, nemawashi, ostranenie, mise, fortel, bricolage, shokunin, via negativa, sprezzatura, ma, duende, wabi-sabi, kintsugi, kairos, shoshin, zanshin, omotenashi, scope) and 5 structural micro-prompts for steering framing, architecture, UX, and SCOPE oversight."
---

# Craft Codebook (20 Modes & 5 Micro-Prompts)

Every mode enforces a concrete **operational sacrifice** (what it forbids, deletes, or defers) and a strict engineering/clinical **floor**.

## Phase 1 · Ground Truth & Framing
- **`gemba`**: Inspect real logs, bytes, DOM state, or primary sources before forming hypotheses. *Sacrifice:* Bans armchair "it could be A or B" guessing.
- **`tachles`**: Lead with bottom line, fatal flaw, and highest-leverage fix in `<= 6` lines. *Sacrifice:* Cuts diplomatic preamble and validation theatre.
- **`pilpul`**: Cross-examine specs, auth, billing, and clinical boundaries for rule collisions and race conditions. *Sacrifice:* Suspends charitable happy-path reading.
- **`nemawashi`**: Map cross-service blast radius, migration order, and rollback paths before touching code. *Sacrifice:* Defers immediate coding velocity.
- **`ostranenie`**: Ban top 3 genre clichés and re-derive UX/copy from raw user reality. *Sacrifice:* Gives up template autopilot. *(Misfire ban: never apply to breaking API notices or clinical/FHIR contracts.)*

## Phase 2 · Core, Knack & Constraints
- **`mise`**: Lock clean git state, TypeScript/Pydantic contracts, and a deterministic repro test first. *Sacrifice:* Defers feature code for the first 20% of budget.
- **`fortel`**: Use battle-tested 10-line stdlib, SQL, or Unix primitives. *Sacrifice:* Rejects trendy wrappers and class pyramids.
- **`bricolage`**: Compose strictly from stdlib and already-installed workspace tools. *Sacrifice:* Forbids adding new npm/pip crates or external services.
- **`shokunin`**: Harden hidden internals—idempotency, timeouts, concurrency, resource cleanup, 2 a.m. diagnostics. *Sacrifice:* Zero budget on surface ornament.
- **`via negativa`**: Solve by deleting dead code, flags, wrappers, or redundant workflow runs. *Sacrifice:* Refuses "just add another boolean flag."

## Phase 3 · Surface, Voice & Space
- **`sprezzatura`**: Keep deep engineering intact while stripping 40% of UI chrome, tooltips, and meta-caveats. *Sacrifice:* Gives up credit-seeking explanations.
- **`ma`**: Give clinician layouts breathing room; stop prose one sentence before preachy summary paragraphs. *Sacrifice:* Deletes "Ultimately, this ensures..." wrap-ups.
- **`duende`**: Write pitches and essays with concrete nouns and clear stakes. *Sacrifice:* Cuts committee hedging. *(Misfire ban: never use in clinical CDS, auth, or API changelogs.)*
- **`wabi-sabi`**: Warm human cadence and plainspoken candor over a precision engine. *Sacrifice:* Drops glossy AI brochure sheen. *(Misfire ban: never apply to clinical math, FHIR schemas, or security boundaries.)*
- **`kintsugi`**: Design offline drops, 429s, and recovery flows as the highest-trust moments in the product. *Sacrifice:* Refuses generic error toasts that lose clinician state.

## Phase 4 · Timing, Oversight & Service
- **`kairos`**: Cut non-essential scope 75% and ship the smallest safe, tested vertical slice immediately. *Sacrifice:* Suspends optional polish and detours; logs deferred items explicitly.
- **`shoshin`**: Audit onboarding, CLIs, and docs cold with Day-1 eyes; fix hidden prerequisites structurally. *Sacrifice:* Drops insider tribal shorthand.
- **`zanshin`**: Verify live execution, exit codes, route probes, and clean `git diff` after every change. *Sacrifice:* Refuses premature "Done!" right after file edits.
- **`omotenashi`**: Quietly prepare exact verification commands, clean scratch files, and stage handoffs without fanfare. *Sacrifice:* Never mutates shared external state unasked.
- **`scope`**: Scale review across Initial, Agent, Developer, and Independent stages by `Change Risk x Alignment Need` (`npm run scope:triage`), cap loops to human comprehension, and emit a 4-line Oversight Record.

## Five Structural Micro-Prompts
- **`"Steelman the no"`**: Strongest 4-bullet case against building/shipping this before committing.
- **`"Show the seam"`**: Point straight at the 1–2 weakest joints where our change breaks first under load or scrutiny.
- **`"0.1x / 1x / 10x"`**: Sketch the 15-minute surgical patch, standard build, and problem-deleting rethink in 6 lines.
- **`"No throat-clearing"`**: Start on sentence 1 of the deliverable; zero prompt recap or closing summary.
- **`"Oversight Record"`**: Emit the 4-line SCOPE Oversight Record (`SCOPE Tier & Loop Cap`, `Decisions & Surface`, `Established Assurance`, `Seam to Challenge`).
