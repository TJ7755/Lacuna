# Motion

Lacuna moves like one liquid. Things do not vanish and get replaced: they become the next thing. Keep that when you add a screen, and read this before you change an animation.

## The idea

Whatever someone learns turns into a bar. One bar is one card, or one mark in an exam question, and it is the same bar on every page. A chart is only an arrangement of bars, so changing the question moves the bars you already have. It never draws a new chart.

If a new screen shows cards, start by asking where their bars come from and where they go.

This is the direction for new and redesigned screens. Some existing screens do not follow it yet.

## Moves already in the app

- **A course is its cards.** Each course in the sidebar and the Study page show the same bars in the same order. Height is how likely the card is to be remembered.
- **An answer becomes its bar.** The words lift off the page, condense, and land in the strip. The next question is already live. Undo brings the words back out of the bar.
- **A bar that keeps its height bobs.** The words knock it up from below and it settles on a spring, with a little passed to its neighbours. That says the answer was taken without claiming better recall.
- **A typed answer rises from its box** to where it is read and marked. The marks are drawn on the learner's own words.
- **A hidden line is a bar as long as its words.** Checking opens the bar into them.
- **Search grows out of its button** and goes back into it.
- **The chosen course and section glide.** One pill moves between them. It never disappears from one and appears in another.
- **The introduction's bars sink away** when it ends, because they were never the learner's cards.
- **Starting work puts the sidebar away.** The page itself does not move.

## Rules

1. **Motion says what happened.** A question condenses into its own bar because that card is what changed. If you cannot say what a movement tells the learner, leave it out.
2. **Keep identity.** Move the object itself, from where it is to where it goes. Do not cross-fade between two things that are the same thing.
3. **Things come from their cause.** A mark pours out of the words that earned it. A row's name and bars become the page's heading and chart, and go back the same way.
4. **Two things never leave the same place at once.** The second mark won by the same words buds off the first. If no single part of the answer earned a mark, nothing flies: the mark fills where it is.
5. **Never make anyone wait.** The next question is live underneath while the last one leaves. Input is accepted throughout.
6. **Everything can be interrupted.** A new target takes over from the present position and speed. Do not queue, restart or jump back. Mashing keys must end in the right place.
7. **Undo runs backwards.** Whatever was absorbed comes back out of where it went.
8. **Curve, stretch and settle.** Travelling shapes set off in one direction and swing across late, stretch along their path, and narrow to fit where they land. The landing answers with one small overshoot. Straight lines at constant size look mechanical.
9. **Stagger slightly.** Bars set off from left to right over about 0.11 s in total, however many there are. Never stagger so that more items take longer.
10. **Reading stays still.** Text people are reading does not move, and nothing loops except while something is really being worked out, such as marking. Frequent actions get small movements. Large ones are for rare moments.
11. **Bars pass behind text.** They never cross over words or controls.
12. **Fluid, not transparent.** Take the fluidity of liquid glass. Leave out the blur and see-through panels.

## Colour carries meaning

- Course colour: due, or needs attention.
- Halfway from course colour to lime: picked from choices, but not yet recalled. The bar does not rise, because height is only for recall.
- Lime: done, studied, or the main action. It is the soul of the app, so do not spend it on decoration.
- Grey: everything else.
- Of the four grades, only Easy may be lime.

A bar changes colour as it lands, so the colour reads as the result of what the learner did.

## Reduced motion and speed

Multiply every duration by the multiplier from `speedMultiplier` in `apps/web/src/state/motionSpeed.ts`. It is 0 when the system asks for reduced motion: skip the movement and show the end state at once. Nothing may be explained by movement alone, so the end state must make sense without it. CSS animations need their own `prefers-reduced-motion` rule.

## Timing

Use the shared durations, easings and springs in `apps/web/src/components/ui/motion.ts`. Small feedback takes 160 ms, local movement about 300 ms and a milestone 600 ms. Anything longer belongs to a rare celebration.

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
- Card strips: `apps/web/src/components/course/CardStrip.tsx`
- The Progress chart: `apps/web/src/components/progress/useBars.ts` moves the bars and `plan.ts`
  beside it says where each one goes; `examPlans.ts` does the same for an exam's lessons and its
  calendar. Bars bend towards a new size if the chart resizes while they move
- Words becoming a bar, and Undo: `apps/web/src/pages/learn/StudyWordsTransition.tsx`
  (`wordsFlight.ts` beside it holds the path the words take, and `barBob.ts` the bob where they land)
- The introduction's bars leaving: `apps/web/src/pages/introduction/sinkBars.ts`
- Typed answers: `apps/web/src/pages/learn/typedAnswerMotion.ts`
- The AI-marking terms growing out of the answer, or the introduction's last button: `apps/web/src/components/learn/JevPermit.tsx`
- Lines learnt by heart: `apps/web/src/pages/learn/recitation/SequenceRecitation.css`
- Search: `apps/web/src/components/search/CommandPalette.tsx`
- Sidebar: `apps/web/src/components/layout/TodaySidebar.tsx`
- Theme previews, whose bars grow again when picked: `apps/web/src/pages/settings/AppearanceSection.tsx`
- Tabs, whose mark slides between them: `apps/web/src/components/course/SlidingTabs.tsx`
- Cards flowing along a shared link: `apps/web/src/components/share/cardStream.ts`
- A shared course's bars standing up: `apps/web/src/components/course/sprout.ts`
- Pasted cards becoming bars: `apps/web/src/components/import/CardImportStrip.tsx`
- Library books, which open where they stand: `apps/web/src/library/Bookshelves.tsx`; `shelves.ts`
  beside it says where each one goes
- The app's window becoming the steps for opening it: `apps/web/src/pages/Download.tsx`
- The landing page, where scrolling carries one set of bars from section to section:
  `apps/web/src/components/landing/flight.ts` moves them, `scenes.ts` says where each one goes and
  `ways.ts` how it gets there
- The Quizlet comparison, on the same engine: `apps/web/src/pages/quizlet/compareScenes.ts` and
  `compareWays.ts`; `wordBars.ts` cuts a word out of the typeface into a fixed number of bars
- A public course's bars growing from the list into its page: the view transition in
  `apps/web/src/pages/courses/CoursePage.css`
- Two versions of a course joining: `apps/web/src/components/course/JoinedStrip.tsx`;
  `apps/web/src/pages/courseMerge/mergeBars.ts` says where each card goes
- The cards an exam covers: `apps/web/src/components/course/ExamCoverage.tsx`
- The Study button opening and closing, and its cross: `apps/web/src/components/learn/StudyExpansion.tsx`
  and `StudyCloseIcon.tsx`
- Marks pouring out of the words that earned them, and one mark budding off another:
  `apps/web/src/components/question-sets/markMotion.ts`; `markMotion.css` beside it draws the dots.
  `QuestionAttemptStrip.tsx` is the row of marks they pour into when a part is finished
- Music's skills, whose bars bend into a timed round and catch the answers flying to them:
  `apps/web/src/music/ui/SkillMap.tsx`; `MusicApp.tsx` above it waits for each answer to land
- The missing bar on the not-found page: `apps/web/src/pages/NotFound.css`, repeated in
  `public/404.html`
- Help answers: `apps/web/src/components/ui/AnimatedDisclosure.tsx`

Update this file when the way Lacuna moves changes.
