# Motion

Lacuna moves like one liquid. Things do not vanish and get replaced: they become the next thing. Keep that when you add a screen, and read this before you change an animation.

## The idea

Whatever someone learns turns into a bar. One bar is one card, or one mark in an exam question, and it is the same bar on every page. A chart is only an arrangement of bars, so changing the question moves the bars you already have. It never draws a new chart.

If a new screen shows cards, start by asking where their bars come from and where they go.

## Rules

1. **Motion says what happened.** A question condenses into its own bar because that card is what changed. If you cannot say what a movement tells the learner, leave it out.
2. **Keep identity.** Move the object itself, from where it is to where it goes. Do not cross-fade between two things that are the same thing.
3. **Things come from their cause.** A mark pours out of the words that earned it. A row's name and bars become the page's heading and chart, and go back the same way.
4. **Two things never leave the same place at once.** The second mark won by the same words buds off the first. If no single part of the answer earned a mark, nothing flies: the mark fills where it is.
5. **Never make anyone wait.** The next question is live underneath while the last one leaves. Input is accepted throughout, and grading commits after about 60 ms.
6. **Everything can be interrupted.** A new target takes over from the present position and speed. Do not queue, restart or jump back. Mashing keys must end in the right place.
7. **Undo runs backwards.** Whatever was absorbed comes back out of where it went.
8. **Curve, stretch and settle.** Travelling shapes set off in one direction and swing across late, stretch along their path, and narrow to fit where they land. The landing answers with one small overshoot. Straight lines at constant size look mechanical.
9. **Stagger slightly.** Bars set off from left to right over about 0.11 s in total, however many there are. Never stagger so that more items take longer.
10. **Reading stays still.** Text people are reading does not move, and nothing loops except while something is really being worked out, such as marking. Frequent actions get small movements. Large ones are for rare moments.
11. **Bars pass behind text.** They never cross over words or controls.
12. **Fluid, not transparent.** Take the fluidity of liquid glass. Leave out the blur and see-through panels.

## Colour carries meaning

- Course colour: due, or needs attention.
- Lime: done, studied, or the main action. It is the soul of the app, so do not spend it on decoration.
- Grey: everything else.
- Of the four grades, only Easy may be lime.

A bar changes colour as it lands, so the colour reads as the result of what the learner did.

## Reduced motion and speed

Multiply every duration by the multiplier from `speedMultiplier` in `apps/web/src/state/motionSpeed.ts`. It is 0 when the system asks for reduced motion: skip the movement and show the end state at once. Nothing may be explained by movement alone, so the end state must make sense without it. CSS animations need their own `prefers-reduced-motion` rule.

## Timings that feel right

These are at normal speed. Prefer the shared values in `apps/web/src/components/ui/motion.ts`.

| Movement | Value |
| --- | --- |
| Hover, press and small feedback | 160 ms |
| Question condensing into its bar | 300 ms, or 280 ms back out on Undo |
| Bar springing up as it lands | 500 ms after a 200 ms delay, 10% overshoot |
| Verdict drop rising into its bar | 320 ms |
| Evidence pouring into a mark | 380 ms, then the mark's 460 ms squash |
| Mark budding off another | 400 ms |
| Mark filling where it is | 520 ms, continuing the breath it was in |
| Row becoming a page | 400 ms |
| Typed words settling into the answer | 460 ms |
| Saved card condensing into its new bar | 320 ms, the bar springing from 290 ms |
| Underlined answers pouring into their bars as study starts | 420 ms |
| Button or row growing into its card | 320 ms, contents fading in from 120 ms |
| Card closing back into its row | 200 ms |
| Answer field growing into the AI marking question | 320 ms, contents fading in from 200 ms so the rising answer has gone by. 200 ms shrinking into the marking dot |
| Search field growing into the search box | 320 ms, or 200 ms folding back |
| Chosen or typed course name becoming the page's heading | 400 ms |
| Courses in the list closing up or making room | 320 ms |
| Introduction's bars sinking away | 260 ms, set off over 110 ms. The next page's words wait until they have nearly gone |
| New mark's dot dropping out of the one above it | 240 ms |
| Exam questions settling after one moves | 280 ms. A question held by its number follows the pointer, and its neighbours take 220 ms to make room |
| Lessons settling after one moves, is added or goes | 280 ms. A held lesson follows the pointer, and its neighbours take 220 ms to make room |
| Bars moving to another lesson when theirs is deleted | 360 ms, set off over 110 ms, behind the words |
| Bars of deleted cards sinking | 220 ms, set off over 80 ms |
| Rows of cards closing up or making room | 280 ms |
| Cover lifting off part of a picture | 240 ms |
| Bars settling on a new day | 760 ms, set off over 110 ms from left to right |
| Bars rearranging | Spring per bar: stiffness 230, damping 25.5 |
| Bars standing up again to show a chosen motion speed | 500 ms, set off over 110 ms from left to right |
| Search lighting up the setting it found | 1.2 s fade behind the row |
| Landing page bars between sections | Tied to the scroll, not timed, and up to 45% paler on the way. Every section has its own movement in `ways.ts`: draw in, fall into days, hop out of the stacks, fold into a line, slide onto a shelf, pack and deal, draw along words, write the logo, gather. Do not use one twice |
| Landing page days passing | The day is tied to the scroll. Each bar then follows on its usual spring |
| Loose card over the opening turning over | 420 ms, with a small overshoot. It shrinks into its own bar with the scroll |
| Bars swaying as the pointer runs along them | Their usual spring, pushed in proportion to the pointer's speed. Landing page only |
| Start button growing into the app | 460 ms, turning from lime to the page's own colour |
| Words of a chosen change folding into its bar | The same as a question condensing. The next change waits for nothing |
| Cards from another course or a paste joining the chart | Each bar flies from where it was, set off over 110 ms |
| A course's cards becoming its QR code | 440 ms, set off over 110 ms, each card landing on squares of the code. It runs backwards when sharing stops |
| Library book standing up as it is chosen | Spring: stiffness 230, damping 22, set off over 110 ms. Shelves rearranging use 300 and 30 |
| Right music answer streaming into its skill's bar | 440 ms, the bar growing from 260 ms |
| Note moving to its next place on the stave | 340 ms, with a small overshoot |
| Listen button filling | As long as the music lasts |
| List opening over the page on a phone | 380 ms, with a small overshoot |
| Window's three buttons changing system | 460 ms, set off over 60 ms. The same three travel along the bar and change shape. A title in their way waits 200 ms |
| App folding into its icon on the Download page | 320 ms, as its window splits in two on a spring: stiffness 260, damping 28. Back runs it backwards |
| Grades splitting from the pill | Spring in `FlowGradeControls.tsx` |

## Building it

- Use transforms and opacity. Avoid animating layout.
- Measure all positions before changing anything, then animate from old to new.
- For hundreds of bars, draw on one canvas with one spring each, and stop the frame loop when everything has settled. Hide the real bars until the drawn ones arrive, so none appear twice.
- Remove temporary shapes when they finish, and mark them `aria-hidden`. Announce results with text in a status region.
- Aim for no frame over 17 ms with 800 bars.

## Before you merge

Check light and dark, a short window, reduced motion and fast repeated key presses. Watch it at an eighth of normal speed too: tangles, double images and jumps that are only a vague oddness at full speed are obvious there.

## Where the code is

- Shared timing and springs: `apps/web/src/components/ui/motion.ts`
- Liquid grades: `apps/web/src/pages/learn/FlowGradeControls.tsx`
- Press feedback: `apps/web/src/components/ui/pressFeedback.ts`
- Redesign prototype, until it moves into the app: `apps/web/src/prototype/`. See `condense`, `release`, `settle`, `regroup` and `become` in `quiet.tsx`; `pour` and `gather` in `notes.tsx`; `Maker` and `fold` in `maker.tsx`; `pour`, `bud` and `fill` in `question.tsx`; `useBars` in `progress.tsx`; `rise` in `settings.tsx`; `sink` in `start.tsx`; `Permit` in `permit.tsx`; `settle` and `grab` in `writer.tsx`; `LessonList`, `glide` and `sinkFrom` in `outline.tsx`; `CardIndex` in `cardlist.tsx`; `Palette`, `carried` and `slide` in `quiet.tsx`; `stream` in `side.tsx`; `music.tsx`; `library.tsx`; `download.tsx`; `gaps.tsx`; and `PhoneList` in `phone.tsx`. The landing page is `landing.tsx`, and `useFlight` in `flight.ts` carries its bars in the ways listed in `ways.ts`. The logo's slices are in `logo.ts`.

Update this file when an animation changes or the prototype moves.
