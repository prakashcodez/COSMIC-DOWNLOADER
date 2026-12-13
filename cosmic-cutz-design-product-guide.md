# Cosmic Cutz: Product, Design and Agent Guide

**Draft for Prakash's review | 11 December 2026**  
Audience: the product owner, designers, Codex, Antigravity and other contributors.  
Status: research and recommendations, not approval to implement. Read alongside `AGENTS.md` and the current `COSMIC_CUTZ_CONTEXT.md`.

## 1. How to use this document

This guide translates established design and product practices into decisions for Cosmic Cutz. It is a good idea if it makes each screen easier to agree on, build and test. It becomes counterproductive if an agent treats this draft as permission to redesign the whole app, copies Apple or CapCut, or assumes every suggested feature is already approved.

**Authority:** current user instructions and `AGENTS.md` take precedence. `COSMIC_CUTZ_CONTEXT.md` remains the sole canonical living project status and change register; this document is a proposed design reference, not a second status handoff. If code, documents and this guide disagree, inspect the current code, flag the discrepancy, and ask the product owner to resolve product decisions. Do not silently replace a selected mock.

**Before work:** read the current context and relevant code; identify the selected screen and milestone. During planning, design review and feature selection, make no application changes until Prakash explicitly approves the specific milestone. Work screen by screen: agree on the screen and features, fix its defects, verify the real journey, then move on. User decisions override recommendations below.

## 2. The product in plain language

Cosmic Cutz is intended to be a focused, local-first Windows video editor. A user should be able to import a local video or supported public video and edit it directly; AI-assisted clipping is optional. Separate workflows cover source intake, clip review, individual editing, live capture and export. Original files and completed exports must be preserved. Four primary navigation entries are Home, Live Monitor, Projects and Settings. More detailed workflow screens are reached from actions and project context.

**Core audience hypothesis:** creators who need to turn longer recordings into short, readable, well-framed videos without sending footage to a cloud service. This is a starting hypothesis, not a validated market claim. Interview different kinds of creators before narrowing the audience or promising a unique feature.

**The first useful result:** choose a source, open it for editing without mandatory detection, select a time range, frame it, save the edits and export a playable video. Treat subtitles as a separately approved milestone that builds on a trustworthy editing flow.

## 3. What Apple, Windows and UX research contribute

Apple's Human Interface Guidelines emphasize platform-aware interaction and accessibility. Microsoft's Fluent guidance emphasizes calm, familiar, coherent Windows experiences. Nielsen's heuristics emphasize visible system status, control, error prevention and recovery. These are complementary principles, not a prescription to imitate a macOS window. [1][2][3]

Apply them as follows:

- **Content first:** the user's footage and the task should receive the strongest visual attention. Remove artwork or metrics that compete with the editing job.
- **Familiar controls:** honor Windows keyboard, window and focus behavior. Label unfamiliar icons, offer tooltips, and keep frequent actions in consistent locations.
- **Clear hierarchy:** one main action per context; related controls grouped near their effect. Distinguish selected, hovered, disabled, loading, error and success states by more than color.
- **Direct manipulation with precision:** dragging is useful for framing and timeline work, but always provide keyboard or numeric alternatives for exact values.
- **Reversible work:** undo and redo where meaningful; show whether changes are unsaved, saving, saved or failed. Never display saved until the relevant version is actually persisted.
- **Truth over decoration:** report real backend/model/export states. If a metric is missing, say unavailable; do not invent a number, waveform, preview or progress estimate.
- **Progressive disclosure:** make the common editing path simple; reveal advanced controls when needed without hiding essential framing or export decisions.
- **Respect attention:** use motion as feedback, not ornament. Respect reduced-motion preferences and do not depend on animated effects to communicate status.

## 4. Design foundations for both themes

The project direction uses Inter for interface text and Sora for headings. The current palette is a reference: action red `#EF4444`, deep red `#B91C1C`, background `#0B0B0C`, surface `#141416`, card `#26262B`, primary text `#E5E7EB` and secondary text `#9CA3AF`. Use restrained red; footage and meaningful status colors provide variety. Avoid generic AI-dashboard imagery, purple/cyan gradients and stock creator art in the actual product.

Use semantic tokens, not scattered hard-coded colors: background, raised surface, border, primary and secondary text, accent, focus, warning, success, error and disabled. Define and check each token independently in light and dark. A red accent suitable for a dark surface may need a darker accessible variant on white; measure the actual foreground/background pair rather than assuming a hex value is compliant.

For web UI, target WCAG 2.2 AA: normal text contrast at least 4.5:1 and large text at least 3:1, subject to the standard's exceptions; non-text control boundaries and focus indicators require their own checks. Keyboard operation, visible focus, accessible names, correctly exposed state and reduced-motion handling are separate requirements. [4][5] Test with Windows display scaling and browser zoom; reflow or scroll controls without clipping. Establish supported minimum window sizes with Prakash and test real layouts before declaring a screen complete.

Use a consistent spacing scale, typographic hierarchy and component states. Treat specific pixel sizes as draft design-system choices to validate with real content, not universal Apple rules. Keep clickable targets comfortably usable for mouse and keyboard; do not apply phone-sized controls blindly to a dense desktop timeline.

## 5. Interaction rules by workflow

**Home:** show brand, implemented New Project and Live Capture actions, genuine recent-project frames, and useful measured local readiness/storage. Empty state explains the first action. Never show a fake project, GPU reading or availability. The current Home code differs from this target; resolve that in its approved screen pass, not as an implicit instruction to redesign now.

**Create/source intake:** make local file and supported URL paths understandable; show what is being copied/downloaded and preserve originals. Offer a clear direct-edit route without requiring AI analysis. For long sources, expose a bounded range when supported. Indicate when a workflow has not been validated with a real source.

**Projects and review:** retain source timecodes, clear project state and real thumbnails. For many projects or moments, provide compact list/table browsing plus search, filters and sorting; avoid requiring users to scan oversized cards. Confirm destructive cleanup and describe exactly what will be deleted and retained.

**Editor:** show source, preview, per-clip trim and framing, and editable time values. Default social framing to 9:16; provide zoom and horizontal/vertical focus with a reset. A crop-focus preset is not subject tracking or a streamer/game split. Keep preview, saved edit and exported result aligned; communicate any limitations honestly. Undo/redo and autosave must survive fast switching and failures without silently losing a newer edit.

**Live Monitor:** keep direct RTMP/RTMPS distinct from optional YouTube paths. Indicate actual connection, capture, selected/available range, storage and errors from backend responses. Provider and tool details in the living context may be stale or inconsistent: inspect the current implementation before making any claim, and never call a real-stream workflow validated without evidence.

**Export:** let users explicitly choose an output folder, see what will be rendered, format and destination, and inspect progress, failure and retry state. Preserve originals and completed exports. A successful UI message should follow actual output verification, not merely a button click.

**Settings:** each option needs a clear effect, current value, save feedback and error recovery. Explain restart requirements and optional downloads. Use styled, keyboard-accessible selection controls where appropriate.

## 6. Subtitle experience: recommendation, not implemented scope

CapCut documents a useful pattern: generate captions, then let the user correct text, timing and style. Kdenlive documents editing subtitles through a track or subtitle window; Shotcut documents a separate speech-to-text job and proofing step. These are workflow references, not authorization to copy proprietary assets or code. [6][7][8]

**Design goal:** help a creator produce readable, correctly timed captions quickly, while keeping human review in control. Caption quality is accuracy, timing, segmentation and readability, not merely bold animated words. Accessibility captions can also need speaker labels and meaningful non-speech sounds. Automatic speech recognition requires review. [9]

Proposed journey, after an approved milestone:

1. Select a clip or time range. Offer manual creation, import of an existing caption file, or optional local speech transcription. State the language, model download, expected resource use when known, and progress/cancel behavior.
2. Show timed segments next to the video. Clicking a segment seeks to it. Edit text and timing; split, merge, add and delete segments; support undo and shortcuts. Clearly distinguish source time from clip-relative time.
3. Give a clear review state and allow replay of a selected segment. Highlight questionable timing or text only if the system has meaningful evidence; never fabricate confidence.
4. Apply readable style presets, then adjust font, size, color, outline, background, position and safe margins. Offer an unobstructed preview; verify actual exported rendering matches the preview. Avoid excessive animation by default.
5. Offer an editable sidecar caption file such as SRT and an explicit burn-in option when implemented. Explain that burned-in text cannot be switched off; sidecar support depends on the target player or platform.

**Data and testing implications:** persist segment text and timestamps per clip; retain the unedited source and handle clip trims and pause cuts with an explicit time-mapping strategy. Decide whether segments are source-timed or edit-timed before implementation, including crossing cut boundaries. Test save/reopen, clip switching, undo, export, cuts, long clips, empty speech and poor audio. Benchmark English, Tamil and mixed-language samples separately on the target hardware before claiming support; do not promise accuracy or word highlighting until alignment is measured. Animated word highlighting and translation are later candidates, not first-release requirements.

## 7. How independent developers actually build products

There is no single process used by developers on X. Public posts show selected milestones, launches and wins, not a representative record of all the unglamorous investigation, bugs or abandoned ideas. Treat social posts as inspiration and look for the underlying evidence: repository issues, releases, contribution instructions, changelogs and actual user reports. Do not infer business success from follower counts or screenshots.

For observable open-source examples, OBS Studio's public issue tracker records problems and platform details; Kdenlive and Shotcut publish workflow documentation; GitHub's contribution guidance explains proposing changes through issues and pull requests. These projects are larger than one person, so borrow their habits, not their organizational overhead. [7][8][10][11]

A realistic small-team cycle for Cosmic Cutz:

1. **Discover:** talk to a few creators; ask them to show a recent editing task and where they lost time. Observe rather than selling an idea. With permission, note anonymized pain points.
2. **Choose:** pick one screen and one outcome. Write what is in scope, what is excluded, constraints and a simple success test. A bounded problem is easier to finish than a 156-feature wishlist.
3. **Sketch and decide:** make a flow or mock, review real states and keyboard behavior, and have Prakash approve the screen and milestone before coding.
4. **Build a small slice:** one owner implements it. Use a separate reviewer only when useful and explicitly requested; avoid conflicting edits. Capture the precise change and known gaps in the canonical context.
5. **Test a real journey:** include empty, loading, error, success, reopen and both themes; for media, inspect the actual produced file. A passing build alone is not end-to-end proof.
6. **Learn and repeat:** watch a few people use the result. Record obstacles, fix serious failures, and only then consider the next screen. Optional public progress posts can invite feedback; they are not a substitute for user testing.

Basecamp's Shape Up is one example of bounding a problem and addressing risks before committing work; its own authors recommend adapting the process to team size. A solo creator need not adopt its six-week schedule. [12]

## 8. Quality gates and agent brief

Before a screen is called complete, capture evidence for: agreed scope and mock; accurate loading/empty/error/success states; keyboard and focus behavior; contrast in both themes; realistic small-window/zoom behavior; real data and safe deletion; persistence/reopen; media playback/export when relevant; and any unresolved limitations. Run appropriate checks for the change. For a Sites handoff specifically, the project instructions require `npm run build` and `npm run test:sites`; these do not replace an end-to-end workflow check.

Use this brief when assigning a future agent:

> Read `AGENTS.md`, `COSMIC_CUTZ_CONTEXT.md` and the relevant current code. Follow the reviewed design guide as a reference, not as implementation approval. Approved screen and milestone: [fill in]. User outcome: [fill in]. In scope: [fill in]. Out of scope: [fill in]. Preserve existing changes and source media. Implement only the approved work. Verify both themes and the actual interaction, including failures and persistence where relevant. Report files, evidence, unresolved issues and update the canonical Change Register when application code changes.

For parallel work, the coordinator assigns non-overlapping scopes and reviews integration. An isolated worktree contains committed state, so explicitly communicate any relevant uncommitted rules; do not assume another agent inherited the parent chat. Agents must not overwrite one another's work or present untested behavior as complete.

## 9. Current evidence and decisions still needed

The prior static review found theme tokens and a theme toggle; a Home metrics component with fixed fallback readings; a timeline ticker that displays whole-clip text while describing itself as playhead-synced; and a potential editor autosave race. These are observations or risks, not a complete live audit. Subtitle styling and burned-in caption export were not found in that inspection. Reproduce the save concern and verify current code before fixing it.

Prakash still needs to select the first screen and specific milestone, approve its layout and feature set, choose how subtitle editing fits the editor, and provide representative media when real quality testing is appropriate. The earlier generated mockups were rejected as insufficient and are not approved implementation references.

## Sources and further reading

Accessed 11 December 2026. Sources inform recommendations; they do not imply endorsement or that Cosmic Cutz implements the described features.

[1] Apple, Designing for macOS: https://developer.apple.com/design/human-interface-guidelines/designing-for-macos/

[2] Microsoft, Windows 11 design principles: https://learn.microsoft.com/en-us/windows/apps/design/design-principles

[3] Nielsen Norman Group, Ten usability heuristics: https://www.nngroup.com/articles/ten-usability-heuristics/

[4] W3C, WCAG 2.2 contrast minimum: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum

[5] W3C, WCAG 2.2 full standard: https://www.w3.org/TR/WCAG22/

[6] CapCut, Recognise subtitles: https://www.capcut.com/help/how-to-recognise-subtitles

[7] Kdenlive, Subtitles manual: https://docs.kdenlive.org/en/effects_and_filters/subtitles.html

[8] Shotcut, Speech to text and subtitles: https://forum.shotcut.org/pub/speech-to-text-subtitles

[9] W3C, Captions and subtitles: https://www.w3.org/WAI/media/av/captions/

[10] OBS Studio public issues: https://github.com/obsproject/obs-studio/issues

[11] GitHub, Contributing to a project: https://docs.github.com/en/get-started/exploring-projects-on-github/contributing-to-a-project

[12] Basecamp, Adjust Shape Up to your size: https://basecamp.com/shapeup/4.1-appendix-02

[13] LosslessCut repository, focused media workflows and contributor materials: https://github.com/mifi/lossless-cut/lossless-cut

Source code licenses differ: evaluate the license, dependencies, attribution and distribution obligations before incorporating any external code. A design reference is not permission to copy its code, artwork or branding.
